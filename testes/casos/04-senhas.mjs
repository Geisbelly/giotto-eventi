// Limite de senhas erradas: 8 por e-mail em 15 minutos; acertar zera; outras contas seguem entrando.
import { caso, pagina, api, novaConta, SITE, SENHA } from '../lib.mjs';

const entrar = (email, senha) => api('/conta/entrar', { metodo: 'POST', corpo: { email, senha } });

export default async function () {
  const c = caso('limite de senhas erradas');
  const a = await novaConta('Tenta'), outra = await novaConta('Outra');
  for (let i = 0; i < 5; i++) await entrar(a.email, 'errada-123');
  c.verificar((await entrar(a.email, SENHA)).status === 200, 'acertar depois de 5 erros funciona e zera o contador');
  const st = [];
  for (let i = 0; i < 9; i++) st.push((await entrar(a.email, 'errada-123')).status);
  c.verificar(st.slice(0, 8).every((s) => s === 401) && st[8] === 429, `8 erros dão 401 e o 9º é bloqueado (${st.join(',')})`);
  const r = await entrar(a.email, SENHA);
  c.verificar(r.status === 429 && r.j.minutos >= 1 && r.j.minutos <= 15, 'durante o bloqueio, nem a senha certa entra');
  c.verificar((await entrar(outra.email, SENHA)).status === 200, 'outra conta do mesmo endereço entra normalmente');
  const p = await pagina();
  await p.goto(SITE + '#inicio'); await p.waitForTimeout(800);
  await p.click('#btn-config'); await p.waitForTimeout(300);
  await p.fill('#form-conta [name=email]', a.email); await p.fill('#form-conta [name=senha]', SENHA);
  await p.click('#form-conta [type=submit]'); await p.waitForTimeout(800);
  c.verificar(/Muitas tentativas/.test(await p.textContent('#conta-erro')), 'o site explica que é preciso esperar');
  await p.context().close();
  return c;
}
