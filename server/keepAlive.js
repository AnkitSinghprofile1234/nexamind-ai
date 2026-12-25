const https = require("https");

const keepAlive = () => {
  // Sirf Render par (ya RENDER_URL set ho tab) apne hi server ko ping karo
  const url = process.env.RENDER_URL || process.env.RENDER_EXTERNAL_URL;
  if (!url) return;
  setInterval(() => {
    https.get(url, (res) => {
      console.log(`Keep-alive ping: ${res.statusCode}`);
    }).on("error", (err) => {
      console.log("Keep-alive error:", err.message);
    });
  }, 14 * 60 * 1000);
};

module.exports = keepAlive;
