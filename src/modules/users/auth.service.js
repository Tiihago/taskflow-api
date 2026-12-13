const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const AppError = require('../../utils/AppError');

const SALT_ROUNDS = 10;
// Usado quando o e-mail não existe, para o login demorar o mesmo tempo nos dois casos.
const DUMMY_HASH = bcrypt.hashSync('senha-inexistente', SALT_ROUNDS);

function createAuthService(usersRepository) {
  function generateToken(user) {
    return jwt.sign({ sub: String(user.id) }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
  }

  return {
    async register({ name, email, password }) {
      const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
      try {
        return await usersRepository.create({ name, email, passwordHash });
      } catch (err) {
        // 23505 = violação do UNIQUE. Só o banco garante isso em cadastros simultâneos.
        if (err.code === '23505') throw new AppError('E-mail já cadastrado', 409);
        throw err;
      }
    },

    async login({ email, password }) {
      const user = await usersRepository.findByEmail(email);
      // Mesma mensagem para e-mail ou senha errados, para não revelar quais e-mails existem.
      const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
      if (!user || !passwordOk) {
        throw new AppError('E-mail ou senha inválidos', 401);
      }

      const { passwordHash, ...publicUser } = user;
      return { token: generateToken(user), user: publicUser };
    },

    async getProfile(userId) {
      const user = await usersRepository.findById(userId);
      if (!user) {
        throw new AppError('Usuário não encontrado', 404);
      }
      return user;
    },
  };
}

module.exports = { createAuthService };
