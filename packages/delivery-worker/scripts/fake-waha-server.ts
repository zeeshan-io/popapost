import { createServer } from "node:http";

const port = Number(process.env.FAKE_WAHA_PORT ?? "8899");
const apiKey = process.env.FAKE_WAHA_API_KEY ?? "fake-waha-key";
const maxRequestBytes = 9 * 1024 * 1024;

const server = createServer((request, response) => {
  if (
    request.method !== "POST" ||
    request.url !== "/api/sendImage" ||
    request.headers["x-api-key"] !== apiKey
  ) {
    response.writeHead(404).end();
    return;
  }

  const chunks: Buffer[] = [];
  let receivedBytes = 0;

  request.on("data", (chunk: Buffer) => {
    receivedBytes += chunk.length;
    if (receivedBytes > maxRequestBytes) {
      request.destroy(new Error("request_too_large"));
      return;
    }
    chunks.push(chunk);
  });

  request.on("end", () => {
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const imageBytes = Buffer.from(body?.file?.data ?? "", "base64");
      const valid =
        body?.session === "default" &&
        typeof body?.chatId === "string" &&
        body.chatId.length > 0 &&
        typeof body?.caption === "string" &&
        body.caption.length > 0 &&
        body?.file?.mimetype === "image/jpeg" &&
        imageBytes.length >= 4 &&
        imageBytes[0] === 0xff &&
        imageBytes[1] === 0xd8 &&
        imageBytes[2] === 0xff &&
        imageBytes[imageBytes.length - 2] === 0xff &&
        imageBytes[imageBytes.length - 1] === 0xd9;

      if (!valid) {
        response.writeHead(400, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "invalid_fake_request" }));
        return;
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ id: `fake-message-${Date.now()}` }), () => {
        console.log(JSON.stringify({ event: "fake_waha_accepted", count: 1 }));
        server.close();
      });
    } catch {
      response.writeHead(400, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "invalid_fake_request" }));
    }
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(JSON.stringify({ event: "fake_waha_ready", port }));
});