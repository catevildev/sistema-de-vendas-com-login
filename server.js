// server.js
const express = require('express');
const mysql = require('mysql');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const port = 3000;

// Configuração do banco
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'fasipe',
    database: 'Topicos'
});

db.connect((err) => {
    if (err) {
        console.error('Erro ao conectar ao banco de dados:', err);
        return;
    }
    console.log('Conectado ao banco de dados MySQL');
});

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rota de login
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const query = 'SELECT * FROM usuarios WHERE Nome = ? AND senha = ?';
    db.query(query, [username, password], (err, results) => {
        if (err) {
            console.error('Erro na consulta:', err);
            return res.status(500).send('Erro interno do servidor');
        }
        if (results.length > 0) {
            res.redirect('/vendas.html');
        } else {
            res.send('Usuário ou senha incorretos.');
        }
    });
});

// === APIs ===

// Buscar clientes (autocomplete)
app.get('/api/clientes', (req, res) => {
    const search = req.query.q || '';
    const query = `SELECT id_cliente, NomeCliente FROM clientes WHERE NomeCliente LIKE ? LIMIT 10`;
    db.query(query, [`%${search}%`], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Buscar produtos
app.get('/api/produtos', (req, res) => {
    const search = req.query.q || '';
    const query = `SELECT id_prod, NomeProduto, Preco, Quantidade FROM produtos WHERE NomeProduto LIKE ? AND Quantidade > 0 LIMIT 10`;
    db.query(query, [`%${search}%`], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Buscar produtos
app.get('/api/produtos/todos', (req, res) => {
    const search = req.query.q || '';
    const query = `SELECT id_prod, NomeProduto, Preco, Quantidade FROM produtos WHERE NomeProduto LIKE ? AND Quantidade > 0 LIMIT 10`;
    db.query(query, [`%${search}%`], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Criar venda
app.post('/api/vendas', (req, res) => {
    const { cliente_id, itens } = req.body;

    if (!cliente_id || !itens || itens.length === 0) {
        return res.status(400).json({ error: 'Dados inválidos' });
    }

    // Iniciar transação
    db.beginTransaction(err => {
        if (err) return res.status(500).json({ error: err.message });

        const total = itens.reduce((sum, item) => sum + (item.preco * item.quantidade), 0);

        const vendaQuery = `INSERT INTO vendas (cliente_id, total) VALUES (?, ?)`;
        db.query(vendaQuery, [cliente_id, total], (err, result) => {
            if (err) {
                return db.rollback(() => res.status(500).json({ error: err.message }));
            }

            const vendaId = result.insertId;
            const itensValues = itens.map(item => [
                vendaId,
                item.produto_id,
                item.quantidade,
                item.preco,
                item.preco * item.quantidade
            ]);

            const itensQuery = `INSERT INTO venda_itens (venda_id, produto_id, quantidade, preco_unitario, subtotal) VALUES ?`;
            db.query(itensQuery, [itensValues], (err) => {
                if (err) {
                    return db.rollback(() => res.status(500).json({ error: err.message }));
                }

                // Atualizar estoque
                const updateEstoque = itens.map(item => {
                    return new Promise((resolve, reject) => {
                        db.query(
                            `UPDATE produtos SET estoque = estoque - ? WHERE id = ?`,
                            [item.quantidade, item.produto_id],
                            (err) => err ? reject(err) : resolve()
                        );
                    });
                });

                Promise.all(updateEstoque)
                    .then(() => {
                        db.commit(err => {
                            if (err) return db.rollback(() => res.status(500).json({ error: err.message }));
                            res.json({ success: true, venda_id: vendaId });
                        });
                    })
                    .catch(err => {
                        db.rollback(() => res.status(500).json({ error: err.message }));
                    });
            });
        });
    });
});

// Servir vendas.html apenas se logado
app.get('/vendas.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'vendas.html'));
});

// Rota inicial (login)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Inicia servidor
app.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
});