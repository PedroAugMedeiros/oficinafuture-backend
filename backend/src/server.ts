import 'dotenv/config';
import app from './app';
import { prisma } from './lib/db';

const port = Number(process.env.PORT || 8000);

const server = app.listen(port, () => {
  console.log(`Oficina Future backend ouvindo em http://localhost:${port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Recebido ${signal}, encerrando...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
