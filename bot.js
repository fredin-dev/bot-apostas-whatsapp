const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const http = require('http');

// Servidor web simples para o Render
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    
    const status = {
        bot: 'WhatsApp Bot Apostas',
        status: 'Online',
        uptime: process.uptime(),
        usuarios_ativos: Object.keys(userData).length,
        mensagens_processadas: mensagensProcessadas,
        timestamp: new Date().toISOString()
    };
    
    res.end(JSON.stringify(status, null, 2));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🌐 Servidor rodando na porta ${PORT}`);
});

// Contador de mensagens para debug
let mensagensProcessadas = 0;

// Configurações do WhatsApp
const client = new Client({
    authStrategy: new LocalAuth({
        dataPath: './auth_data'
    }),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu'
        ]
    }
});

// Sistema de dados
let userData = {};

function saveData() {
    try {
        fs.writeFileSync('apostas_data.json', JSON.stringify(userData, null, 2));
        console.log('✅ Dados salvos');
    } catch (error) {
        console.log('❌ Erro ao salvar dados:', error.message);
    }
}

function initUser(userId) {
    if (!userData[userId]) {
        userData[userId] = {
            apostas: [],
            estatisticas: {
                total_apostas: 0,
                primeiro_registro: new Date().toISOString()
            }
        };
        console.log(`📝 Novo usuário: ${userId}`);
    }
}

function processarAposta(userId, mensagem) {
    console.log(`🔄 Processando aposta de ${userId}: ${mensagem}`);
    
    const regex = /^(.+?)\s*-\s*(\d+(?:[,.]\d{2})?)\s*-\s*(ganho|perda|win|loss|g|p)$/i;
    const match = mensagem.match(regex);
    
    if (!match) {
        console.log('❌ Formato inválido');
        return '❌ *Formato inválido!*\n\n' +
               '📝 Use: `Nicho - Valor - Resultado`\n' +
               '💡 Exemplo: `Futebol - 27,90 - ganho`';
    }
    
    const nicho = match[1].trim();
    const valor = parseFloat(match[2].replace(',', '.'));
    const resultado = match[3].toLowerCase();
    const isGanho = ['ganho', 'win', 'g'].includes(resultado);
    
    initUser(userId);
    
    const aposta = {
        nicho,
        valor: isGanho ? valor : -valor,
        resultado: isGanho ? 'Ganho' : 'Perda',
        data: new Date().toISOString()
    };
    
    userData[userId].apostas.push(aposta);
    userData[userId].estatisticas.total_apostas++;
    
    saveData();
    
    console.log(`✅ Aposta registrada: ${nicho} - R$ ${valor} - ${aposta.resultado}`);
    
    return `✅ *Aposta registrada!*\n\n` +
           `🎯 ${nicho}: R$ ${valor.toFixed(2)} (${aposta.resultado})\n` +
           `📊 Total de apostas: ${userData[userId].estatisticas.total_apostas}`;
}

function gerarRelatorio(userId) {
    console.log(`📊 Gerando relatório para ${userId}`);
    
    initUser(userId);
    
    if (userData[userId].apostas.length === 0) {
        return '📊 *RELATÓRIO*\n\n❌ Nenhuma aposta registrada ainda.';
    }
    
    let saldoTotal = 0;
    let totalApostas = userData[userId].apostas.length;
    
    userData[userId].apostas.forEach(aposta => {
        saldoTotal += aposta.valor;
    });
    
    return `📊 *RELATÓRIO GERAL*\n\n` +
           `🎲 Total de apostas: ${totalApostas}\n` +
           `💰 Saldo total: R$ ${saldoTotal.toFixed(2)}\n` +
           `${saldoTotal >= 0 ? '🟢 LUCRO' : '🔴 PREJUÍZO'}`;
}

// Eventos do cliente
client.on('qr', (qr) => {
    console.log('📱 QR Code gerado! Escaneie com o WhatsApp:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('✅ BOT CONECTADO E PRONTO!');
    console.log('🔥 Aguardando mensagens...');
});

client.on('message', async (message) => {
    mensagensProcessadas++;
    
    console.log('📨 MENSAGEM RECEBIDA:');
    console.log('  From:', message.from);
    console.log('  Body:', message.body);
    console.log('  FromMe:', message.fromMe);
    console.log('  Type:', message.type);
    
    // Ignorar mensagens próprias
    if (message.fromMe) {
        console.log('⏭️ Ignorando mensagem própria');
        return;
    }
    
    // Ignorar grupos
    if (message.from.endsWith('@g.us')) {
        console.log('⏭️ Ignorando mensagem de grupo');
        return;
    }
    
    const userId = message.from;
    const texto = message.body.trim();
    
    console.log(`🤖 Processando comando: "${texto}"`);
    
    try {
        let resposta = '';
        
        // Comando ajuda
        if (texto.toLowerCase() === '/ajuda' || texto.toLowerCase() === '/start') {
            console.log('🆘 Comando ajuda detectado');
            resposta = `🤖 *BOT FUNCIONANDO!*\n\n` +
                      `📝 *Como usar:*\n` +
                      `\`Futebol - 25,50 - ganho\`\n\n` +
                      `📊 *Relatório:*\n` +
                      `\`/relatorio\`\n\n` +
                      `✅ *Bot online e respondendo!*`;
        }
        // Comando relatório
        else if (texto.toLowerCase().startsWith('/relatorio')) {
            console.log('📊 Comando relatório detectado');
            resposta = gerarRelatorio(userId);
        }
        // Detectar aposta
        else if (texto.includes('-') && (
            texto.toLowerCase().includes('ganho') || 
            texto.toLowerCase().includes('perda') || 
            texto.toLowerCase().includes('g ') || 
            texto.toLowerCase().includes('p ') ||
            texto.toLowerCase().endsWith(' g') ||
            texto.toLowerCase().endsWith(' p')
        )) {
            console.log('🎯 Aposta detectada');
            resposta = processarAposta(userId, texto);
        }
        // Teste simples
        else if (texto.toLowerCase() === 'teste') {
            console.log('🧪 Comando teste');
            resposta = '✅ *BOT FUNCIONANDO PERFEITAMENTE!*\n\n' +
                      `📅 ${new Date().toLocaleString('pt-BR')}\n` +
                      `🔢 Mensagem #${mensagensProcessadas}`;
        }
        // Mensagem padrão
        else {
            console.log('❓ Comando não reconhecido');
            resposta = `❓ Não entendi: "${texto}"\n\n` +
                      `Digite *teste* para verificar se estou funcionando\n` +
                      `Digite */ajuda* para ver os comandos`;
        }
        
        console.log(`📤 Enviando resposta: "${resposta.substring(0, 50)}..."`);
        
        await message.reply(resposta);
        
        console.log('✅ Resposta enviada com sucesso!');
        
    } catch (error) {
        console.log('❌ ERRO ao processar mensagem:');
        console.error(error);
        
        try {
            await message.reply('❌ Erro interno. Digite *teste* para verificar.');
        } catch (replyError) {
            console.log('❌ ERRO ao enviar resposta de erro:');
            console.error(replyError);
        }
    }
});

client.on('disconnected', (reason) => {
    console.log('⚠️ Bot desconectado:', reason);
});

// Inicializar
console.log('🚀 INICIANDO BOT...');
console.log('📍 Versão DEBUG ativa');

client.initialize();