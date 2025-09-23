const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const http = require('http');

console.log('🚀 INICIANDO BOT - VERSÃO COM EVENTOS ALTERNATIVOS');

// Servidor web
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Bot WhatsApp Online - ' + new Date().toLocaleString());
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log('🌐 Servidor web na porta', PORT);
});

// Cliente com configuração diferente
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage'
        ]
    }
});

let messageCount = 0;
let apostasData = {};

// Funções auxiliares
function salvarAposta(userId, nicho, valor, tipo) {
    if (!apostasData[userId]) {
        apostasData[userId] = [];
    }
    
    apostasData[userId].push({
        nicho: nicho,
        valor: tipo === 'ganho' ? valor : -valor,
        tipo: tipo,
        data: new Date().toLocaleDateString('pt-BR')
    });
    
    console.log(`💾 Aposta salva: ${nicho} - ${valor} - ${tipo}`);
}

function calcularSaldo(userId) {
    if (!apostasData[userId] || apostasData[userId].length === 0) {
        return 0;
    }
    return apostasData[userId].reduce((total, aposta) => total + aposta.valor, 0);
}

// Eventos do cliente
client.on('qr', (qr) => {
    console.log('🔥 NOVO QR CODE GERADO!');
    console.log('==========================================');
    qrcode.generate(qr, { small: true });
    console.log('==========================================');
    console.log('📱 Escaneie com WhatsApp para conectar');
});

client.on('ready', () => {
    console.log('✅ BOT PRONTO E CONECTADO!');
    console.log('🎯 Sistema de mensagens ativado');
    console.log('🔄 Aguardando mensagens...');
    
    // Verificar se conseguimos acessar chats
    setTimeout(async () => {
        try {
            const chats = await client.getChats();
            console.log(`📱 ${chats.length} chats encontrados`);
            console.log('✅ Acesso aos chats confirmado');
        } catch (error) {
            console.log('❌ Erro ao acessar chats:', error.message);
        }
    }, 5000);
});

client.on('authenticated', () => {
    console.log('🔐 Autenticação bem-sucedida');
});

client.on('auth_failure', msg => {
    console.error('❌ Falha na autenticação:', msg);
});

client.on('disconnected', reason => {
    console.log('⚠️ Desconectado:', reason);
});

// Evento principal de mensagens
client.on('message', async (msg) => {
    messageCount++;
    
    console.log('🚨🚨🚨 MENSAGEM DETECTADA! 🚨🚨🚨');
    console.log(`📊 Contador: ${messageCount}`);
    console.log(`📱 De: ${msg.from}`);
    console.log(`💬 Texto: "${msg.body}"`);
    console.log(`👤 FromMe: ${msg.fromMe}`);
    console.log(`📋 Tipo: ${msg.type}`);
    console.log(`🕐 Hora: ${new Date().toLocaleString()}`);
    console.log('🚨🚨🚨🚨🚨🚨🚨🚨🚨🚨🚨🚨🚨🚨');
    
    await processarMensagem(msg);
});

// Evento alternativo para mensagens
client.on('message_create', async (msg) => {
    console.log('📩 EVENTO MESSAGE_CREATE disparado');
    console.log(`Conteúdo: ${msg.body}`);
    await processarMensagem(msg);
});

// Função para processar mensagem
async function processarMensagem(msg) {
    const texto = msg.body.trim().toLowerCase();
    const userId = msg.from;
    
    console.log('🔄 PROCESSANDO MENSAGEM...');
    
    try {
        let resposta = '';
        
        if (texto === 'teste') {
            resposta = `✅ BOT FUNCIONANDO PERFEITAMENTE!\n\n` +
                      `📊 Mensagem #${messageCount}\n` +
                      `🕐 ${new Date().toLocaleString('pt-BR')}\n` +
                      `🎯 Sistema operacional!`;
            console.log('🧪 Preparando resposta de teste');
        }
        
        else if (texto === 'ajuda' || texto.startsWith('/ajuda')) {
            resposta = `🤖 BOT DE APOSTAS ATIVO\n\n` +
                      `📝 Como usar:\n` +
                      `Futebol - 25,50 - ganho\n` +
                      `Tennis - 15,00 - perda\n\n` +
                      `📊 Digite: saldo\n` +
                      `🧪 Digite: teste`;
            console.log('ℹ️ Preparando resposta de ajuda');
        }
        
        else if (texto === 'saldo') {
            const saldo = calcularSaldo(userId);
            const total = apostasData[userId] ? apostasData[userId].length : 0;
            
            resposta = `📊 RELATÓRIO DE APOSTAS\n\n` +
                      `🎲 Total: ${total} apostas\n` +
                      `💰 Saldo: R$ ${saldo.toFixed(2)}\n\n` +
                      `${saldo >= 0 ? '🟢 RESULTADO POSITIVO' : '🔴 RESULTADO NEGATIVO'}`;
            console.log('📊 Preparando resposta de saldo');
        }
        
        else if (msg.body.includes('-') && (msg.body.includes('ganho') || msg.body.includes('perda'))) {
            const partes = msg.body.split('-');
            if (partes.length === 3) {
                const nicho = partes[0].trim();
                const valor = parseFloat(partes[1].trim().replace(',', '.'));
                const resultado = partes[2].trim().toLowerCase();
                
                if (!isNaN(valor) && valor > 0) {
                    const tipo = resultado.includes('ganho') ? 'ganho' : 'perda';
                    salvarAposta(userId, nicho, valor, tipo);
                    
                    resposta = tipo === 'ganho' 
                        ? `✅ GANHO REGISTRADO!\n\n🎯 ${nicho}\n💰 +R$ ${valor.toFixed(2)}`
                        : `❌ PERDA REGISTRADA!\n\n🎯 ${nicho}\n💸 -R$ ${valor.toFixed(2)}`;
                    
                    console.log(`💾 Aposta ${tipo} registrada`);
                } else {
                    resposta = '❌ Valor inválido! Use apenas números.';
                }
            } else {
                resposta = '❌ Formato incorreto!\nUse: Nicho - Valor - Resultado';
            }
        }
        
        else {
            resposta = `❓ Comando não reconhecido: "${msg.body}"\n\n` +
                      `Digite "teste" para verificar funcionamento\n` +
                      `Digite "ajuda" para ver comandos`;
            console.log('❓ Comando não reconhecido');
        }
        
        console.log(`📤 ENVIANDO RESPOSTA: "${resposta.substring(0, 50)}..."`);
        
        await msg.reply(resposta);
        
        console.log('✅ RESPOSTA ENVIADA COM SUCESSO!');
        
    } catch (error) {
        console.error('❌ ERRO no processamento:');
        console.error(error);
        
        try {
            await msg.reply('❌ Erro no sistema. Digite "teste" para verificar.');
        } catch (e) {
            console.error('❌ Erro ao enviar mensagem de erro:', e);
        }
    }
}

// Inicializar
console.log('🔄 Inicializando cliente...');

client.initialize().catch(error => {
    console.error('❌ ERRO na inicialização:', error);
    process.exit(1);
});

// Monitor de status
setInterval(() => {
    console.log(`💓 Status: ${messageCount} mensagens processadas`);
    if (messageCount === 0) {
        console.log('⚠️  ATENÇÃO: Nenhuma mensagem foi recebida ainda');
        console.log('📱 Certifique-se de estar mandando mensagem do número correto');
    }
}, 60000); // A cada 1 minuto