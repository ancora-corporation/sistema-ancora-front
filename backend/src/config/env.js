import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SEED_DEMO: z.enum(['true', 'false']).default('false'),
  ML_SERVICE_URL: z.string().url().optional().or(z.literal('')),
  ML_SERVICE_TOKEN: z.string().optional(),
  ML_MODEL_VERSION: z.string().trim().max(100).optional().or(z.literal('')),
}).superRefine((config, context) => {
  if (config.NODE_ENV !== 'production') return;
  if (config.JWT_SECRET.startsWith('replace-with-')) {
    context.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'Defina um segredo JWT próprio antes de iniciar em produção.' });
  }
  if (config.SEED_DEMO === 'true') {
    context.addIssue({ code: 'custom', path: ['SEED_DEMO'], message: 'Dados demonstrativos não podem ser habilitados em produção.' });
  }
  if (config.CORS_ORIGIN.split(',').some((origin) => origin.trim() === '*')) {
    context.addIssue({ code: 'custom', path: ['CORS_ORIGIN'], message: 'Informe as origens permitidas explicitamente em produção.' });
  }
  if (config.ML_SERVICE_URL && (!config.ML_MODEL_VERSION || /synthetic/i.test(config.ML_MODEL_VERSION))) {
    context.addIssue({ code: 'custom', path: ['ML_MODEL_VERSION'], message: 'Informe a versão aprovada de um modelo não sintético antes de habilitar ML em produção.' });
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Configuração inválida:', z.treeifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
