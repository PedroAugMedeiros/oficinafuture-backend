import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import authRouter from './routes/auth';
import { clientesRouter, fornecedoresRouter } from './routes/clientes';
import { veiculosRouter } from './routes/veiculos';
import { pecasRouter } from './routes/pecas';
import {
  ordensServicoAppRouter,
  ordensServicoRouter,
} from './routes/ordensServico';
import { HttpError, sendError } from './lib/http';

const app = express();

// Barra final opcional nas rotas (/api/clientes/ == /api/clientes)
app.set('strict routing', false);
app.disable('x-powered-by');

const corsOrigin = process.env.CORS_ORIGIN?.trim();
app.use(
  cors({
    origin:
      !corsOrigin || corsOrigin === '*'
        ? true
        : corsOrigin.split(',').map((o) => o.trim()),
  }),
);
app.use(express.json({ limit: '10mb' }));

function health(_req: Request, res: Response): void {
  res.json({
    status: 'ok',
    service: 'oficina-future-backend',
    timestamp: new Date().toISOString(),
  });
}
app.get('/', health);
app.get('/health', health);
app.get('/api/health', health);

app.use('/api/auth', authRouter);
app.use('/api/clientes', clientesRouter);
app.use('/api/fornecedores', fornecedoresRouter);
app.use('/api/veiculos', veiculosRouter);
app.use('/api/pecas', pecasRouter);
app.use('/api/ordens-servico', ordensServicoRouter);
app.use('/api/ordens-servico-app', ordensServicoAppRouter);

app.use((_req: Request, res: Response) => {
  sendError(res, 404, 'Rota não encontrada.');
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    sendError(res, err.status, err.message);
    return;
  }
  // JSON malformado no body
  if (err instanceof SyntaxError && 'body' in err) {
    sendError(res, 400, 'JSON inválido no corpo da requisição.');
    return;
  }
  console.error(err);
  sendError(res, 500, 'Erro interno do servidor.');
});

export default app;
