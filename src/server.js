import app from "./app.js";
import prisma from "./config/database.js";
import env from "./config/env.js";

const PORT = env.port;

async function startServer() {
  try {
    await prisma.$connect();

    console.log("Database connected");

    app.listen(PORT, () => {
      console.log(`TinyLink server started at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to database:", error);
    process.exit(1);
  }
}

startServer();
