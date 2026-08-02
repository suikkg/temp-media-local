// Mock pages module for tests — avoids ESM import issue with Jest
function loginPage(msg) { return '<html>login</html>'; }
function publicHomePage(items) { return '<html>home</html>'; }
function adminPage() { return '<html>admin</html>'; }
function statsPage() { return '<html>stats</html>'; }
module.exports = { loginPage, publicHomePage, adminPage, statsPage };
