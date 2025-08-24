import express from "express";
import axios from "axios";
import crypto from "crypto";

const app = express();
app.use(express.json());

const PORT = process.env.PARTNER_PORT || 5001;
const TRACKER_POSTBACK = process.env.TRACKER_POSTBACK || "http://localhost:5000/postback";
const SECRET = process.env.SECRET || "supersecret";

const clicks = [];
let txCounter = 0;

// sign params
function signParams(params) {
  console.log("Signing params:", params);
  console.log("Using SECRET:", SECRET);
  
  const canonical = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join("&");
  
  console.log("Canonical string for signing:", canonical);

  const signature = crypto.createHmac("sha256", SECRET)
    .update(canonical)
    .digest("hex");
    
  console.log("Generated signature:", signature);
  
  return signature;
}

// retry logic
async function sendWithRetry(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      await axios.get(url);
      return true;
    } catch {
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
  return false;
}

// track endpoint (отримує click)
app.get("/track", (req, res) => {
  console.log("Track endpoint called with params:", req.query);
  const clickData = {
    sub3: req.query.sub3,
    sub6: req.query.sub6,
    ip: req.ip,
    ua: req.headers["user-agent"]
  };
  clicks.push(clickData);
  console.log("Click added to array:", clickData);
  console.log("Current clicks array:", clicks);
  res.json({ status: "tracked", sub3: req.query.sub3 });
});

// deterministic conversion
app.get("/convert/deterministic", async (req, res) => {
  const { clickid } = req.query;
  txCounter++;
  const tx_id = `tx_${txCounter}`;

  const params = { clickid, payout: "10", tx_id };
  const sig = signParams(params);

  const allParams = new URLSearchParams({...params, sig});
  const url = `${TRACKER_POSTBACK}?${allParams}`;
  const success = await sendWithRetry(url);

  res.json({ status: success ? "sent" : "failed", url });
});

// probabilistic conversion
app.get("/convert/probabilistic", async (req, res) => {
  const { sub3, ip, ua, event_type } = req.query;
  txCounter++;
  const tx_id = `tx_${txCounter}`;

  const params = { sub3, ip, ua, event_type, tx_id };
  const sig = signParams(params);

  const allParams = new URLSearchParams({...params, sig});
  const url = `${TRACKER_POSTBACK}?${allParams}`;
  const success = await sendWithRetry(url);

  res.json({ status: success ? "sent" : "failed", url });
});

// debug
app.get("/debug/clicks", (req, res) => {
    console.log("Debug clicks endpoint called");
    console.log("Current clicks:", clicks);
    res.json(clicks);
});

app.listen(PORT, () => console.log(`🤝 Partner on port ${PORT}`));
