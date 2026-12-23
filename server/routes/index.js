var express = require('express');
var router = express.Router();

// GET / - Отображение главной страницы
router.get('/', function(req, res, next) {
  res.render('index', { title: 'Express' });
});

module.exports = router;
