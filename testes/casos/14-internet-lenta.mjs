// Internet lenta: o preço do evento (/config, pedido quando o site abre) chega depois de a pessoa começar a
// preencher "Criar conta".
// Antes, a chegada do preço redesenhava o formulário e apagava o nome já digitado; a falha aparecia de vez
// em quando no fluxo principal, conforme a API respondia antes ou depois da digitação.
import { caso, pagina, entrar, SITE, SENHA } from '../lib.mjs';

export default async function () {
  const c = caso('internet lenta');
  const v = await pagina();
  // Segura a resposta do /config (pedida quando o site abre) até a pessoa já ter digitado o nome.
  let soltar;
  const liberado = new Promise((ok) => { soltar = ok; });
  let pedido = false;
  await v.route(/\/config$/, async (rota) => { pedido = true; await liberado; await rota.continue(); });
  await entrar(v, null, '#inicio');

  await v.click('#inicio .btn.grande[data-modo="criar"] >> nth=0');
  await v.fill('#form-conta [name=nome]', 'Pessoa Devagar');
  c.verificar(pedido, 'o site pede o preço à API');
  c.verificar(!/R\$/.test(await v.textContent('#config')), 'sem resposta ainda, o texto aparece sem o preço');

  soltar();
  const comPreco = await v.waitForFunction(() => /R\$/.test(document.querySelector('#config').textContent), null, { timeout: 10000 }).then(() => true, () => false);
  c.verificar(comPreco, 'o preço aparece quando a API responde');
  c.verificar(await v.inputValue('#form-conta [name=nome]') === 'Pessoa Devagar', 'o nome digitado continua lá depois que o preço chega');

  const email = `lenta.${Date.now()}@teste.local`;
  await v.fill('#form-conta [name=email]', email);
  await v.fill('#form-conta [name=senha]', SENHA);
  await v.click('#form-conta [type=submit]');
  await v.waitForFunction(() => localStorage.getItem('lep.usuario'), null, { timeout: 10000 }).catch(() => {});
  const logado = await v.evaluate(() => JSON.parse(localStorage.getItem('lep.usuario') || 'null'));
  c.verificar(logado && logado.email === email && logado.nome === 'Pessoa Devagar', 'a conta é criada com o nome digitado');
  c.verificar(!v.erros.length, `sem erros na página${v.erros.length ? `: ${v.erros.join(' | ')}` : ''}`);
  await v.context().close();
  return c;
}
