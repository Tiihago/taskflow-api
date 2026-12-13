const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const AppError = require('../../utils/AppError');
const validate = require('../../middlewares/validate');
const auth = require('../../middlewares/auth');
const { registerSchema, loginSchema } = require('./users.schemas');

function createAuthRoutes(authService) {
  const router = Router();

  router.post('/register', validate(registerSchema), async (req, res) => {
    const user = await authService.register(req.validated.body);
    res.status(201).json(user);
  });

  // shortcut: conta por IP na memória do processo; atrás de proxy, configurar "trust proxy",
  // e com várias instâncias, usar um store compartilhado (ex.: Redis).
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    handler: (req, res, next) =>
      next(new AppError('Muitas tentativas de login. Tente de novo em alguns minutos.', 429)),
  });

  router.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
    const result = await authService.login(req.validated.body);
    res.json(result);
  });

  return router;
}

function createUsersRoutes(authService) {
  const router = Router();

  router.get('/me', auth, async (req, res) => {
    const user = await authService.getProfile(req.userId);
    res.json(user);
  });

  return router;
}

module.exports = { createAuthRoutes, createUsersRoutes };
