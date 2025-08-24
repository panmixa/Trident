import express from "express";
import crypto from "crypto";

const app = express();
app.use(express.json());

const PORT = process.env.TRACKER_PORT || 5000;
const SECRET = process.env.SECRET || "supersecret";

const clicks = [];
const conversions = [];
const processedTx = new Set();

// згенерувати clickid
function generateClickId() {
  return crypto.randomBytes(8).toString("hex");
}

// перевірка підпису
function verifySignature(params, sig) {
  console.log("Verifying signature with params:", params);
  console.log("Received signature:", sig);
  
  const canonical = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join("&");
  
  console.log("Canonical string:", canonical);

  const expected = crypto.createHmac("sha256", SECRET)
    .update(canonical)
    .digest("hex");
  
  console.log("Expected signature:", expected);
  console.log("Signatures match:", expected === sig);

  return expected === sig;
}

// click endpoint
app.get("/click", (req, res) => {
  const clickid = generateClickId();
  clicks.push({
    clickid,
    sub6: req.query.sub6 || null,
    ua: req.headers["user-agent"],
    ip: req.ip
  });

  const partnerUrl = req.query.partner_url;
  if (partnerUrl) {
    const redirectUrl = `${partnerUrl}?sub3=${clickid}&sub6=${req.query.sub6 || ""}`;
    return res.redirect(302, redirectUrl);
  }

  res.json({ clickid });
});

// conversion postback
app.get("/postback", (req, res) => {
  console.log("Postback received with query params:", req.query);
  
  const { sig, ...allParams } = req.query;
  const { tx_id, ...params } = allParams;
  console.log("Extracted tx_id:", tx_id);
  console.log("Extracted sig:", sig);
  console.log("All params for verification (including tx_id):", allParams);

  if (tx_id && processedTx.has(tx_id)) {
    console.log("Duplicate tx_id detected:", tx_id);
    return res.json({ status: "duplicate" });
  }

  if (!verifySignature(allParams, sig)) {
    console.log("Signature verification failed");
    return res.status(400).json({ error: "Invalid signature" });
  }
  
  console.log("Signature verified successfully");

  conversions.push({ ...params, tx_id });
  if (tx_id) processedTx.add(tx_id);

  res.json({ status: "ok" });
});

// debug
app.get("/debug/clicks", (req, res) => res.json(clicks));
app.get("/debug/conversions", (req, res) => res.json(conversions));

app.listen(PORT, () => console.log(`🚀 Tracker on port ${PORT}`));
