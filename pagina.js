(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const lim = v => Math.min(1, Math.max(0, v));
  const faixa = (p, a, b) => lim((p - a) / (b - a));
  const suave = t => t * t * (3 - 2 * t);

  /* Quantidade de quadros de cada sequência (pasta quadros/<nome>/001.jpg...) */
  const SEQ = { hero: 96, ponta: 96, jato: 96 };

  /* brilho medio dos cantos de cada quadro da abertura (0 preto .. 255 branco) */
  const BRILHO_HERO = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,3,3,4,5,7,8,9,10,13,17,20,24,31,38,45,54,66,76,87,99,112,122,133,147,161,174,185,196,207,214,220,225,229,232,235,239,244,248,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,250,251,251,251,251,251,251,251,251,251,251,251,251];

  const filmes = {};
  $$('canvas.filme').forEach(c => {
    const nome = c.dataset.seq;
    filmes[nome] = { c, ctx: c.getContext('2d'), imgs: [], atual: 0, desenhado: null, ajuste: c.dataset.ajuste, carregado: false };
  });

  function carregar(nome) {
    const f = filmes[nome];
    if (f.carregado) return;
    f.carregado = true;
    for (let i = 0; i < SEQ[nome]; i++) {
      const im = new Image();
      im.onload = () => { f.desenhado = null; pedir(); };
      im.src = `quadros/${nome}/${String(i + 1).padStart(3, '0')}.jpg${nome === 'hero' ? '?v=10' : ''}`;
      f.imgs.push(im);
    }
  }

  function desenhar(f, p) {
    const i = Math.round(lim(p) * (f.imgs.length - 1));
    let img = f.imgs[i];
    /* se o quadro ainda não chegou, usa o mais próximo já carregado */
    for (let d = 1; img && !img.naturalWidth && d < f.imgs.length; d++) {
      const v = f.imgs[i - d] || f.imgs[i + d];
      if (v && v.naturalWidth) img = v;
    }
    if (!img || !img.naturalWidth) return;
    const W = f.c.clientWidth, H = f.c.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    const chave = img.src + W + 'x' + H;
    if (f.desenhado === chave) return;
    f.desenhado = chave;
    if (f.c.width !== Math.round(W * dpr)) f.c.width = Math.round(W * dpr);
    if (f.c.height !== Math.round(H * dpr)) f.c.height = Math.round(H * dpr);
    const ctx = f.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const iw = img.naturalWidth, ih = img.naturalHeight, celular = W <= 860;
    let e = Math.max(W / iw, H / ih), x, y;
    if (f.ajuste === 'cobre') {
      /* abertura: o aparelho inteiro sempre visivel, fundo liso dos dois lados */
      e = celular ? W / iw * 2.1 : Math.max(W / iw, H / ih * 0.9);
      x = (W - iw * e) / 2;
      y = H * (celular ? 0.44 : 0.41) - ih * e / 2;
    } else if (celular) {
      /* no celular o assunto fica na metade de cima */
      e = H * 0.58 / ih;
      const foco = f.ajuste === 'direita' ? 0.42 : 0.24;
      x = W / 2 - iw * e * foco;
      y = 40;
    } else {
      /* ultrassom: a peça (a 36% do quadro) vai para a direita; jato fica à esquerda */
      x = f.ajuste === 'direita' ? W * 0.68 - iw * e * 0.36 : -W * 0.02;
      y = (H - ih * e) / 2;
    }
    ctx.drawImage(img, x, y, iw * e, ih * e);
    if (f.c.dataset.seq === 'hero') {
      /* esfuma as bordas que ficam dentro da tela para nao aparecer emenda */
      const alt = ih * e, borda = alt * 0.18;
      ctx.globalCompositeOperation = 'destination-out';
      [[y, y + borda, y > 0], [y + alt, y + alt - borda, y + alt < H]].forEach(([de, ate, dentro]) => {
        if (!dentro) return;
        const g = ctx.createLinearGradient(0, de, 0, ate);
        g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, Math.min(de, ate) - 1, W, borda + 2);
      });
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* progresso 0..1 de cada cena presa */
  const progresso = el => {
    const r = el.getBoundingClientRect();
    return lim(-r.top / Math.max(1, r.height - innerHeight));
  };

  /* manifesto: quebra em palavras */
  const frase = $('#frase');
  const palavras = [];
  const quebrar = no => {
    [...no.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(t => {
          if (!t.trim()) { frag.append(t); return; }
          const s = document.createElement('span');
          s.textContent = t;
          palavras.push(s);
          frag.append(s);
        });
        n.replaceWith(frag);
      } else if (n.className === 'marca') palavras.push(n);   /* a logo acende junto */
      else quebrar(n);
    });
  };
  quebrar(frase);

  const passos = $$('.hero .passo');
  let abertura = 0;   /* avanço automático do vídeo de abertura */
  const modos = $$('.modo'), telas = $$('.display img');
  const giroImgs = $$('.giro-palco img'), giroTxt = $$('.giro-legendas p');
  const trilho = $('#trilho');

  const CENAS = {
    hero(p, el) {
      const pp = Math.max(p, abertura);
      desenhar(filmes.hero, pp);
      const L = BRILHO_HERO[Math.round(lim(pp) * 95)] / 255;
      const fx = el.querySelector('.fixo');
      fx.style.background = `rgb(${Math.round(L * 255)},${Math.round(L * 255)},${Math.round(L * 255)})`;
      el.classList.toggle('branco', L > 0.5);
      $('.veu', el).style.opacity = 1 - Math.min(1, L * 4);
      passos.forEach((el, i) => {
        const a = +el.dataset.de, b = +el.dataset.ate;
        const entra = i === 0 ? 1 : faixa(p, a, a + 0.07);
        const sai = b > 1 ? 1 : 1 - faixa(p, b - 0.07, b);
        const o = Math.min(entra, sai);
        el.style.opacity = o;
        el.style.transform = `translateY(${(1 - o) * 30}px)`;
      });
      /* leve penumbra só enquanto o título está por cima da explosão */
      $('#penumbra').style.opacity = 0.62 * (1 - suave(faixa(p, 0.20, 0.34)));
      $('#dica').style.opacity = p < 0.03 ? 1 : 0;
    },
    manifesto(p) {
      const n = Math.round(faixa(p, 0.02, 0.82) * palavras.length);
      palavras.forEach((s, i) => s.classList.toggle('on', i < n));
    },
    soma(p, el) {
      const junta = suave(faixa(p, 0.3, 0.6));
      const troca = suave(faixa(p, 0.55, 0.75));
      $('.peca-e', el).style.transform = `translateX(${junta * 8}vw)`;
      $('.peca-d', el).style.transform = `translateX(${-junta * 8}vw)`;
      const palco = $('.soma-palco', el);
      palco.style.opacity = 1 - troca;
      palco.style.transform = `scale(${1 - troca * 0.25})`;
      const fim = $('.soma-final', el);
      fim.style.opacity = troca;
      fim.style.transform = `translateY(${(1 - troca) * 60}px) scale(${0.85 + troca * 0.15})`;
    },
    ultrassom(p, el) {
      desenhar(filmes.ponta, p);
      $$('.fatos li', el).forEach(li => li.classList.toggle('on', p >= +li.dataset.em));
    },
    diamante(p, el) {
      $('.diamante-img img', el).style.transform = `scale(${1 + suave(faixa(p, 0, 0.9)) * 0.9})`;
    },
    jato(p, el) {
      desenhar(filmes.jato, p);
      $$('.fatos li', el).forEach(li => li.classList.toggle('on', p >= +li.dataset.em));
    },
    macro(p, el) {
      const figs = $$('figure', el), n = figs.length;
      const t = faixa(p, 0.01, 0.99) * n;
      figs.forEach((f, k) => {
        const d = t - k;                     /* 0..1 = vez desta foto */
        const entra = k === 0 ? 1 : faixa(d, -0.18, 0.12);
        const sai = k === n - 1 ? 1 : 1 - faixa(d, 0.82, 1.12);
        f.style.opacity = Math.min(entra, sai);
        $('img', f).style.transform = `scale(${1 + lim((d + 0.2) / 1.4) * 0.32})`;
        const antes = k === 0 ? 1 : faixa(d, 0.05, 0.28);
        const depois = k === n - 1 ? 1 : 1 - faixa(d, 0.72, 0.9);
        $('figcaption', f).style.opacity = Math.min(antes, depois);
      });
    },
    tela(p) {
      const i = Math.min(3, Math.floor(faixa(p, 0.05, 0.95) * 4));
      telas.forEach((t, k) => t.classList.toggle('on', k === i));
      modos.forEach((m, k) => m.classList.toggle('on', k === i));
    },
    giro(p) {
      const i = Math.min(giroImgs.length - 1, Math.floor(faixa(p, 0.03, 0.97) * giroImgs.length));
      giroImgs.forEach((m, k) => m.classList.toggle('on', k === i));
      giroTxt.forEach((m, k) => m.classList.toggle('on', k === i));
    },
    detalhes(p) {
      const sobra = Math.max(0, trilho.scrollWidth - innerWidth);
      trilho.style.transform = `translateX(${-faixa(p, 0.08, 0.94) * sobra}px)`;
    },
    final(p, el) {
      $('.final-img', el).style.transform = `scale(${1.12 - suave(p) * 0.12})`;
    }
  };

  /* parede de macros: cada coluna anda numa velocidade */
  const parede = $('.colunas'), colunas = $$('.coluna');
  function moverParede() {
    const r = parede.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const t = lim((innerHeight - r.top) / (innerHeight + r.height));
    colunas.forEach((c, i) => {
      const sobra = Math.max(0, c.scrollHeight - r.height);
      const v = i % 2 ? 1 - t : t;           /* alterna subindo e descendo */
      c.style.transform = `translateY(${-v * sobra}px)`;
    });
  }

  /* ampliar foto */
  const lupa = $('#lupa');
  $$('.coluna button').forEach(b => b.addEventListener('click', () => {
    $('img', lupa).src = b.dataset.grande;
    $('img', lupa).alt = $('img', b).alt;
    lupa.showModal();
  }));
  lupa.addEventListener('click', () => lupa.close());

  const cenas = $$('.cena');
  let pendente = false;
  function atualizar() {
    pendente = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    $('#barra').style.transform = `scaleX(${lim(scrollY / max)})`;
    moverParede();
    cenas.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -innerHeight * 0.5 || r.top > innerHeight * 1.5) return;
      CENAS[el.dataset.cena]?.(progresso(el), el);
    });
  }
  function pedir() {
    if (!pendente) { pendente = true; requestAnimationFrame(atualizar); }
  }

  /* carrega cada sequência um pouco antes de ela aparecer */
  const antes = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) $$('canvas.filme', e.target).forEach(c => carregar(c.dataset.seq));
  }), { rootMargin: '150% 0px' });
  cenas.forEach(c => antes.observe(c));
  carregar('hero');

  /* ao abrir a página a explosão dispara sozinha; depois a rolagem assume */
  const FIM_ABERTURA = 0.2;
  function dispararAbertura() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { abertura = FIM_ABERTURA; pedir(); return; }
    let inicio = null;
    const passo = t => {
      inicio ??= t;
      abertura = FIM_ABERTURA * lim((t - inicio) / 2400);
      pedir();
      if (abertura < FIM_ABERTURA) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
  /* espera os quadros da abertura chegarem (no máximo 3 s) */
  const primeiros = filmes.hero.imgs.slice(0, 22).map(im => im.decode().catch(() => {}));
  Promise.race([Promise.all(primeiros), new Promise(r => setTimeout(r, 3000))]).then(dispararAbertura);

  const surgir = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visto'); surgir.unobserve(e.target); }
  }), { threshold: 0.15 });
  $$('.surge').forEach(el => surgir.observe(el));

  addEventListener('scroll', pedir, { passive: true });
  addEventListener('resize', () => { Object.values(filmes).forEach(f => f.desenhado = null); pedir(); });
  atualizar();
})();
