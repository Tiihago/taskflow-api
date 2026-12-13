const AppError = require('../utils/AppError');

function notFound(req, res) {
  res.status(404).json({ error: `Rota ${req.method} ${req.originalUrl} não encontrada` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    const body = { error: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.statusCode).json(body);
  }

  // JSON mal formatado no corpo da requisição
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido no corpo da requisição' });
  }

  // Outros erros do Express causados pelo cliente (ex.: corpo grande demais, URL inválida)
  if (err.status >= 400 && err.status < 500) {
    const error = err.status === 413 ? 'Corpo da requisição grande demais' : 'Requisição inválida';
    return res.status(err.status).json({ error });
  }

  console.error(err);
  return res.status(500).json({ error: 'Erro interno do servidor' });
}

module.exports = { notFound, errorHandler };
