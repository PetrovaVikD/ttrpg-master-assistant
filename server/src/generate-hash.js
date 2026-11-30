import bcrypt from 'bcrypt';

const password = '123456'; // пароль, который ты хочешь использовать
const saltRounds = 10;

const hash = await bcrypt.hash(password, saltRounds);
console.log('Пароль:', password);
console.log('Хеш:', hash);