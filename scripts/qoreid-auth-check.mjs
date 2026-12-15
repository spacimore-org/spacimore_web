
const clientId = process.env.QOREID_CLIENT_ID;
const secret = process.env.QOREID_CLIENT_SECRET;
const baseUrl = process.env.QOREID_BASE_URL || "https://api.qoreid.com";

if (!clientId || !secret) {
  console.error("Missing QoreID credentials in environment.");
  process.exit(1);
}

const response = await fetch(`${baseUrl}/token`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  body: JSON.stringify({
    clientId,
    secret,
  }),
  cache: "no-store",
});

const responseText = await response.text();

let result;
try {
  result = JSON.parse(responseText);
} catch {
  result = null;
}

console.log("QoreID HTTP status:", response.status);
console.log("Authentication successful:", response.ok);

if (result && typeof result === "object") {
  console.log("Response fields:", Object.keys(result));
} else {
  console.log("Response received:", Boolean(responseText));
}

if (!response.ok) {
  console.error("Authentication failed. Check your credentials and QoreID access.");
  process.exit(1);
}
