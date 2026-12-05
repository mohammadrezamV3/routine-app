// ترتیب مهمه: tailwind اول، بعد جایگزین‌های مرورگر قدیمی (postcss-compat.js)،
// آخر autoprefixer. باز‌کردن :is() و بقیه‌ی جایگزین‌ها توی همون پلاگین‌ن.
// مسیر پلاگین محلی مطلقه چون Turbopack اسم پلاگین رو مثل پکیج resolve می‌کنه (نسبی به cwd نیست).
const path = require("path");
module.exports = {
  plugins: {
    tailwindcss: {},
    [path.join(__dirname, "postcss-compat.js")]: {},
    autoprefixer: {},
  },
};
