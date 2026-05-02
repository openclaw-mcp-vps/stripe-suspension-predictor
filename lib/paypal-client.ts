type PayPalTransaction = {
  id: string;
  amount: number;
  currency: string;
  status: "succeeded" | "refunded" | "disputed" | "failed";
  createdAt: string;
  customerCountry?: string;
  paymentMethod?: string;
};

function getPayPalBaseUrl() {
  const env = (process.env.PAYPAL_ENV ?? "sandbox").toLowerCase();
  return env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

async function getPayPalAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are required for PayPal live sync");
  }

  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });

  if (!response.ok) {
    throw new Error(`PayPal auth failed with status ${response.status}`);
  }

  const json = (await response.json()) as { access_token?: string };

  if (!json.access_token) {
    throw new Error("PayPal auth did not return an access token");
  }

  return json.access_token;
}

function mapPayPalStatus(rawStatus: string): PayPalTransaction["status"] {
  const status = rawStatus.toUpperCase();

  if (status.includes("CHARGEBACK") || status.includes("REVERSAL") || status.includes("DISPUTE")) {
    return "disputed";
  }

  if (status.includes("REFUND")) {
    return "refunded";
  }

  if (status.includes("DENIED") || status.includes("FAILED") || status.includes("DECLINED")) {
    return "failed";
  }

  return "succeeded";
}

export async function fetchPayPalTransactionSnapshot() {
  const token = await getPayPalAccessToken();

  const endDate = new Date();
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 90);

  const query = new URLSearchParams({
    start_date: startDate.toISOString(),
    end_date: endDate.toISOString(),
    fields: "all",
    page_size: "100",
    page: "1"
  });

  const response = await fetch(`${getPayPalBaseUrl()}/v1/reporting/transactions?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error(`PayPal transaction fetch failed with status ${response.status}`);
  }

  const json = (await response.json()) as {
    transaction_details?: Array<{
      transaction_info?: {
        transaction_id?: string;
        transaction_status?: string;
        transaction_initiation_date?: string;
        transaction_amount?: {
          value?: string;
          currency_code?: string;
        };
      };
      payer_info?: {
        country_code?: string;
      };
    }>;
  };

  const transactionDetails = json.transaction_details ?? [];

  const transactions = transactionDetails.reduce<PayPalTransaction[]>((acc, detail) => {
    const info = detail.transaction_info;
    const amountRaw = info?.transaction_amount?.value;
    const amount = amountRaw ? Number(amountRaw) : 0;
    const id = info?.transaction_id ?? "";
    const createdAt = info?.transaction_initiation_date ?? "";

    if (!id || !createdAt || Number.isNaN(amount)) {
      return acc;
    }

    acc.push({
      id,
      amount,
      currency: info?.transaction_amount?.currency_code?.toLowerCase() ?? "usd",
      status: mapPayPalStatus(info?.transaction_status ?? ""),
      createdAt,
      customerCountry: detail.payer_info?.country_code,
      paymentMethod: "paypal"
    });

    return acc;
  }, []);

  return { transactions };
}
