import app from "./app.js";
import prisma from "./config/database.js";
import env from "./config/env.js";

const PORT = env.port;
let server;

async function startServer() {
  try {
    await prisma.$connect();

    console.log("Database connected");

    server = app.listen(PORT, () => {
      console.log(`TinyLink server started at http://localhost:${PORT}/api/v1`);
    });
  } catch (error) {
    console.error("Failed to connect to database:", error);
    process.exit(1);
  }
}

const shutdown = async (signal) => {
  console.log(`${signal} received. Shutting down...`);

  if (server) {
    server.close(async () => {
      try {
        await prisma.$disconnect();

        console.log("Server shut down gracefully");
        process.exit(0);
      } catch (error) {
        console.error("Error during shutdown:", error);
        process.exit(1);
      }
    });
  }
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startServer();
