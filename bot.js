const { Client, NoAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const http = require('http');

console.log('🚀 INICIANDO BOT - VERSÃO MINIMAL');

// Servidor web para Render
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Bot WhatsApp Online - ' + new Date().toLocaleString());
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log('🌐 Servidor web na porta', PORT);
});

// Cliente WhatsApp com configuração mínima
const client = new Client({
    authStrategy: new NoAuth(),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-web-security',
            '--disable-features=VizDisplayCompositor'
        ]
    }
});

// Dados simples na memória
let apostasData = {};
let messageCount = 0;

// Função para salvar aposta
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
    
    console.log(`💾 Aposta salva: ${userId} - ${nicho} - ${valor} - ${tipo}`);
}

// Função para calcular saldo
function calcularSaldo(userId) {
    if (!apostasData[userId] || apostasData[userId].length === 0) {
        return 0;
    }
    
    return apostasData[userId].reduce((total, aposta) => total + aposta.valor, 0);
}

// Eventos do cliente
client.on('qr', (qr) => {
    console.log('🔥 QR CODE GERADO!');
    console.log('📱 Escaneie com seu WhatsApp:');
    console.log('==========================================');
    qrcode.generate(qr, { small: true });
    console.log('==========================================');
});

client.on('ready', () => {
    console.log('✅ BOT CONECTADO COM SUCESSO!');
    console.log('🎯 Pronto para receber mensagens!');
});

client.on('authenticated', () => {
    console.log('🔐 Autenticado com sucesso!');
});

client.on('auth_failure', (msg) => {
    console.error('❌ Falha na autenticação:', msg);
});

client.on('disconnected', (reason) => {
    console.log('⚠️ Desconectado:', reason);
});

// Processar mensagens
client.on('message', async (msg) => {
    messageCount++;
    
    console.log('🚨 =================================');
    console.log(`📨 MENSAGEM RECEBIDA #${messageCount}`);
    console.log(`📱 De: ${msg.from}`);
    console.log(`💬 Texto: "${msg.body}"`);
    console.log(`👤 FromMe: ${msg.fromMe}`);
    console.log(`📋 Type: ${msg.type}`);
    console.log(`🕐 Timestamp: ${new Date().toLocaleString()}`);
    console.log('🚨 =================================');
    
    // Verificar se é mensagem própria
    if (msg.fromMe) {
        console.log('⏭️ IGNORANDO: Mensagem enviada por mim mesmo');
        console.log('💡 DICA: Mande mensagem de OUTRO número ou conversa com você mesmo');
        return;
    }
    
    // Verificar se é grupo
    if (msg.from.endsWith('@g.us')) {
        console.log('⏭️ IGNORANDO: Mensagem de grupo');
        console.log('💡 DICA: Use conversa individual, não grupo');
        return;
    }
    
    console.log('✅ MENSAGEM VÁLIDA - PROCESSANDO...');
    
    const texto = msg.body.trim().toLowerCase();
    const userId = msg.from;
    
    try {
        let resposta = '';
        
        // Comando teste
        if (texto === 'teste') {
            resposta = `✅ BOT FUNCIONANDO!\n\n` +
                      `🕐 ${new Date().toLocaleString('pt-BR')}\n` +
                      `📊 Mensagem #${messageCount}`;
            console.log('🧪 Respondendo teste');
        }
        
        // Comando ajuda
        else if (texto === '/ajuda' || texto === '/start' || texto === 'ajuda') {
            resposta = `🤖 *BOT DE APOSTAS*\n\n` +
                      `📝 *Como usar:*\n` +
                      `Futebol - 25,50 - ganho\n` +
                      `Tennis - 15,00 - perda\n\n` +
                      `📊 Digite: *saldo*\n` +
                      `🧪 Digite: *teste*`;
            console.log('ℹ️ Respondendo ajuda');
        }
        
        // Ver saldo
        else if (texto === 'saldo' || texto === 'relatorio') {
            const saldo = calcularSaldo(userId);
            const totalApostas = apostasData[userId] ? apostasData[userId].length : 0;
            
            resposta = `📊 *SEU SALDO*\n\n` +
                      `🎲 Apostas: ${totalApostas}\n` +
                      `💰 Saldo: R$ ${saldo.toFixed(2)}\n\n` +
                      `${saldo >= 0 ? '🟢 LUCRO' : '🔴 PREJUÍZO'}`;
            console.log('📊 Respondendo saldo');
        }
        
        // Detectar aposta: Nicho - Valor - Resultado
        else if (msg.body.includes('-')) {
            const partes = msg.body.split('-');
            
            if (partes.length === 3) {
                const nicho = partes[0].trim();
                const valorStr = partes[1].trim().replace(',', '.');
                const resultado = partes[2].trim().toLowerCase();
                const valor = parseFloat(valorStr);
                
                if (!isNaN(valor) && valor > 0) {
                    if (resultado.includes('ganho') || resultado === 'g' || resultado.includes('win')) {
                        salvarAposta(userId, nicho, valor, 'ganho');
                        resposta = `✅ *GANHO REGISTRADO!*\n\n` +
                                  `🎯 ${nicho}\n` +
                                  `💰 +R$ ${valor.toFixed(2)}`;
                        console.log('✅ Aposta ganho registrada');
                    }
                    else if (resultado.includes('perda') || resultado === 'p' || resultado.includes('loss')) {
                        salvarAposta(userId, nicho, valor, 'perda');
                        resposta = `❌ *PERDA REGISTRADA!*\n\n` +
                                  `🎯 ${nicho}\n` +
                                  `💸 -R$ ${valor.toFixed(2)}`;
                        console.log('❌ Aposta perda registrada');
                    }
                    else {
                        resposta = `❓ Resultado inválido!\n\n` +
                                  `Use: ganho, perda, g ou p`;
                        console.log('❓ Resultado inválido');
                    }
                }
                else {
                    resposta = `❌ Valor inválido!\n\n` +
                              `Use apenas números`;
                    console.log('❌ Valor inválido');
                }
            }
            else {
                resposta = `❌ Formato inválido!\n\n` +
                          `Use: Nicho - Valor - Resultado\n` +
                          `Ex: Futebol - 25,50 - ganho`;
                console.log('❌ Formato inválido');
            }
        }
        
        // Mensagem não reconhecida
        else {
            resposta = `❓ Não entendi: "${msg.body}"\n\n` +
                      `Digite *ajuda* para ver comandos\n` +
                      `Digite *teste* para testar`;
            console.log('❓ Comando não reconhecido');
        }
        
        // Enviar resposta
        console.log(`📤 Enviando: "${resposta.substring(0, 30)}..."`);
        await msg.reply(resposta);
        console.log('✅ Resposta enviada!');
        
    } catch (error) {
        console.error('❌ ERRO ao processar mensagem:');
        console.error(error);
        
        try {
            await msg.reply('❌ Erro interno\nDigite *teste* para verificar');
        } catch (err) {
            console.error('❌ Erro ao enviar resposta de erro:', err);
        }
    }
});

// Inicializar cliente
console.log('🔄 Inicializando cliente WhatsApp...');

client.initialize().catch(error => {
    console.error('❌ ERRO FATAL na inicialização:');
    console.error(error);
    process.exit(1);
});

// Log de status a cada 30 segundos
setInterval(() => {
    console.log(`💓 Bot ativo - ${messageCount} mensagens processadas`);
}, 30000);