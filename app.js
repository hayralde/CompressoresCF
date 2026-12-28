(function () {
  "use strict";
  var D = window.DATA;
  var KEY = "cmp-casa-forca-v1";
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };

  /* ---------- estado salvo no navegador ---------- */
  function blank() { return { leituras: {}, etapas: {}, c4: {}, pecas: {}, exec: {}, log: [] }; }
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || "{}"); return Object.assign(blank(), o); }
    catch (e) { return blank(); }
  }
  var S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  /* ---------- datas ---------- */
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  function diff(a, b) { return Math.round((a - b) / 86400000); }
  function br(d) { return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); }
  function brs(d) { return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0"); }
  var today = (function () { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); })();
  var fmtN = function (n) { return Math.round(n).toLocaleString("pt-BR"); };

  /* ---------- leituras e projeção ---------- */
  function leituras(c) {
    var extra = S.leituras[c.id] || [];
    var all = c.leituras.concat(extra).slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; });
    var st4 = S.c4.start || D.c4.inicio;
    if (c.novo && st4 && !all.length) all = [{ data: st4, horas: 0 }];
    return all;
  }
  function last(c) { var l = leituras(c); return l.length ? l[l.length - 1] : null; }
  function weekFor(d) {
    for (var i = 0; i < D.rodizio.length; i++) {
      var w = D.rodizio[i];
      if (d >= parse(w.ini) && d <= parse(w.fim)) return w;
    }
    return null;
  }
  function rate(c, d) {
    if (c.novo) return S.c4.horasDia != null && S.c4.horasDia !== "" ? +S.c4.horasDia : D.horasPorDia;
    if (d > parse(D.bloqueioDesde || "2026-11-10")) return bloq(c) ? 0 : D.horasPorDia;
    var w = weekFor(d);
    if (!w) return d > parse(D.rodizio[D.rodizio.length - 1].fim) ? D.horasPorDia : 0;
    return w.on.indexOf(c.id) >= 0 ? D.horasPorDia : 0;
  }
  // devolve {horasHoje, data8000, curva:[{d,h}]}
  function simular(c) {
    var L = last(c);
    if (!L) return null;
    var d = parse(L.data), h = L.horas, curva = [{ d: new Date(d), h: h }], horasHoje = h, data8000 = null;
    if (today <= d) horasHoje = h;
    for (var i = 0; i < 900; i++) {
      d = addDays(d, 1);
      h += rate(c, d);
      curva.push({ d: new Date(d), h: h });
      if (d <= today) horasHoje = h;
      if (!data8000 && h >= D.metaHoras) { data8000 = new Date(d); if (d > today) break; }
    }
    if (L.horas >= D.metaHoras) data8000 = parse(L.data);
    return { horasHoje: Math.min(horasHoje, 99999), data8000: data8000, curva: curva, leitura: L, estimado: parse(L.data) < today };
  }
  function info() {
    return D.compressores.map(function (c) {
      var sim = simular(c);
      return { c: c, idx: D.compressores.indexOf(c), sim: sim };
    });
  }

  /* ---------- etapas e prazos ---------- */
  function etapaState(cid, eid) { return (S.etapas[cid] || {})[eid] || {}; }
  function setEtapa(cid, eid, patch) {
    S.etapas[cid] = S.etapas[cid] || {};
    S.etapas[cid][eid] = Object.assign({}, S.etapas[cid][eid], patch);
    save();
  }
  function prazos(inf) {
    if (!inf.sim || !inf.sim.data8000) return null;
    return D.etapas.map(function (e) {
      var st = etapaState(inf.c.id, e.id);
      var dl = addDays(inf.sim.data8000, -e.dias);
      var dd = diff(dl, today);
      var cls = st.done ? "done" : dd < 0 ? "bad" : dd <= 14 ? "warn" : "idle";
      return { e: e, st: st, dl: dl, dd: dd, cls: cls };
    });
  }
  function proxima(lista) { return lista.filter(function (x) { return !x.st.done; })[0] || null; }
  function dTxt(dd) {
    if (dd === 0) return "hoje";
    if (dd === 1) return "amanhã";
    if (dd === -1) return "venceu ontem";
    return dd < 0 ? "atrasada " + (-dd) + " dias" : "em " + dd + " dias";
  }

  /* ---------- apoio ---------- */
  var INF = [];
  var brl = function (n) { return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  function cmpById(id) { return D.compressores.filter(function (x) { return x.id === id; })[0]; }
  function infOf(id) { return INF.filter(function (i) { return i.c.id === id; })[0]; }
  function c4St(id) { return ((S.c4.itens || {})[id]) || (D.c4.feitos || {})[id] || {}; }
  function ativos() { return D.compressores.filter(function (c) { return !c.novo || c4St("lib").done; }); }
  function pecaSt(id, eid) {
    var s = (S.pecas[id] || {})[eid];
    if (s) return s;
    var ex = (D.pecasExec || {})[id];   // peças já instaladas conforme as OS da Supertec
    return ex ? { done: true, date: eid === "ins" ? ex : "" } : {};
  }
  function achById(id) { return D.achados.filter(function (a) { return a.id === id; })[0]; }
  function achDone(a) { return a.sit === "feito" || !!S.exec["ach:" + a.id] || (!!a.pecaId && !!pecaSt(a.pecaId, "ins").done); }
  function bloq(c) { return !!c.bloqueio && c.bloqueio.ate.some(function (id) { var a = achById(id); return a && !achDone(a); }); }
  function rotLast(t, c) {
    var v = S.exec[t.id + ":" + c.id] || (D.execInicial || {})[t.id + ":" + c.id], d = v ? parse(v) : null;
    if (t.tipo === "leitura") { var l = last(c), dl = l ? parse(l.data) : null; if (dl && (!d || dl > d)) d = dl; }
    return d;
  }
  function dataHoras(sim, alvo) {
    if (!sim) return null;
    for (var i = 0; i < sim.curva.length; i++) if (sim.curva[i].h >= alvo) return sim.curva[i].d;
    return null;
  }
  function addAnos(d, n) { return new Date(d.getFullYear() + n, d.getMonth(), d.getDate()); }
  var curto = function (id) { return id; };

  /* ---------- o que fazer: uma linha por assunto ---------- */
  function tarefas() {
    var out = [];
    // revisão de 8000 h: uma linha por etapa, juntando os compressores
    var eg = {};
    INF.forEach(function (inf) {
      if (inf.c.novo) return;
      var p = prazos(inf), n = p && proxima(p); if (!n) return;
      var g = eg[n.e.id] = eg[n.e.id] || { e: n.e, d: n.dl, ids: [] };
      g.ids.push(inf.c.id); if (n.dl < g.d) g.d = n.dl;
    });
    Object.keys(eg).forEach(function (k) {
      var g = eg[k];
      out.push({ t: "Revisão 8000 h: " + g.e.nome.replace(" do Serviço B", "").toLowerCase(), ids: g.ids, d: g.d,
        act: { t: "etapa", ids: g.ids.map(function (id) { return id + ":" + g.e.id; }) } });
    });
    // peças ainda não instaladas
    D.pecas.forEach(function (q) {
      if (!q.itens.some(function (i) { return !i.garantia; })) return;
      var e = D.etapasPeca.filter(function (x) { return !pecaSt(q.id, x.id).done; })[0];
      if (e) out.push({ t: e.nome + " (proposta " + q.id + ")", ids: [q.cmp], d: null, act: { t: "peca", ids: [q.id + ":" + e.id] } });
    });
    // achados em aberto
    D.achados.forEach(function (a) {
      if (a.acao && !achDone(a)) out.push({ t: a.curto || a.acao, ids: a.cmp.split(","), d: null, act: { t: "ach", id: a.id } });
    });
    // entrega do C4: uma linha só
    var n4 = D.c4.pendencias.filter(function (p) { return !c4St(p.id).done; }).length;
    if (n4) out.push({ t: "Fechar as pendências de entrega do C4 (" + n4 + ")", ids: ["C4"], d: null, go: "#C4" });
    // rotinas que vencem em até 7 dias
    D.tarefas.forEach(function (t) {
      if (t.rastrear === false) return;
      var ids = [], min = null, sem = false;
      ativos().forEach(function (c) {
        var l = rotLast(t, c), d = l ? addDays(l, t.dias) : null;
        if (d && diff(d, today) > 7) return;
        ids.push(c.id); if (!d) sem = true; else if (!min || d < min) min = d;
      });
      if (ids.length) out.push({ t: t.nome, ids: ids, d: min, nota: sem ? "sem registro" : "", act: { t: "rot", keys: ids.map(function (id) { return t.id + ":" + id; }) } });
    });
    var peso = function (x) { return x.d ? x.d.getTime() : 8e15; };
    return out.sort(function (a, b) { return peso(a) - peso(b); });
  }

  var LISTA = [];
  function itemHtml(x) {
    var i = LISTA.push(x) - 1, dd = x.d ? diff(x.d, today) : null;
    var quando = dd === null ? (x.nota || "pendente") : dd < 0 ? "atrasado " + (-dd) + (dd === -1 ? " dia" : " dias") : dd === 0 ? "hoje" : "até " + brs(x.d);
    return '<div class="it' + (dd !== null && dd < 0 ? " bad" : dd !== null && dd <= 14 ? " warn" : "") + '"><span class="t">' + esc(x.t) + '</span>' +
      '<span class="m">' + x.ids.map(curto).join(" · ") + ' — <b>' + quando + '</b></span>' +
      (x.go ? '<a class="go" href="' + x.go + '">Ver</a>' : x.act ? '<button type="button" data-i="' + i + '">Feito</button>' : '') + '</div>';
  }
  function lista(arr, vazio) { return '<div class="box">' + (arr.length ? arr.map(itemHtml).join("") : '<div class="empty muted">' + vazio + '</div>') + '</div>'; }
  function bloco(titulo, corpo) { return '<details data-k="' + esc(titulo) + '"><summary>' + esc(titulo) + '</summary><div class="box">' + corpo + '</div></details>'; }
  function linha(tit, txt, done) { return '<div class="row' + (done ? " done" : "") + '">' + (tit ? '<b>' + esc(tit) + '</b>' : '') + esc(txt) + '</div>'; }

  /* ---------- tela principal ---------- */
  function marco(inf) {
    var c = inf.c, sim = inf.sim;
    if (bloq(c)) return c.bloqueio.motivo;
    if (!sim) return "Sem leitura";
    var alvo = c.novo ? 4000 : D.metaHoras, d = c.novo ? dataHoras(sim, 4000) : sim.data8000;
    if (!c.novo && sim.horasHoje >= alvo) return "Passou das " + fmtN(alvo) + " h: confirmar o serviço";
    return (c.novo ? "1º serviço (4.000 h)" : "Revisão 8000 h") + (d ? " em " + br(d) : ": sem data") + " · faltam " + fmtN(Math.max(0, alvo - sim.horasHoje)) + " h";
  }
  function horas(sim) { return sim ? (sim.estimado ? "~" : "") + fmtN(sim.horasHoje) + " h" : "—"; }
  function cartao(inf, link) {
    var c = inf.c, b = bloq(c);
    return '<a class="cmp" style="--cc:var(--c' + (inf.idx + 1) + ')"' + (link ? ' href="#' + c.id + '"' : '') + '><b>' + c.id + '</b><span class="st' + (b ? " bad" : "") + '">' + (b ? "PARADO" : "LIGADO") + '</span><span class="h">' + horas(inf.sim) + '</span><small>' + esc(marco(inf)) + '</small></a>';
  }
  function referencia() {
    var M = D.manual;
    return bloco("Plano de manutenção (manual e PMOC)",
      M.servicos.map(function (s) {
        return linha("Serviço " + s.id + " · " + fmtN(s.horas) + " h" + (s.tempo ? " ou " + s.tempo : ""), M.itens.filter(function (i) { return i[s.id]; }).map(function (i) { return i.nome; }).join("; "));
      }).join("") +
      D.tarefas.map(function (t) { return linha(t.nome + " · " + t.per + " · " + t.resp, t.acao); }).join("") +
      linha("Fonte", M.fonte + ". Com óleo Roto Xtend Duty, óleo e filtro de óleo ficam só no Serviço B."));
  }
  function telaInicio() {
    return setores(0) + '<h2>Compressores</h2><div class="box">' + INF.map(function (i) { return cartao(i, true); }).join("") + '</div>' +
      '<h2>O que fazer</h2>' + lista(tarefas(), "Nada pendente.") + referencia();
  }

  /* ---------- tela de um compressor ---------- */
  function telaCmp(c) {
    var inf = infOf(c.id), id = c.id;
    var meus = tarefas().filter(function (x) { return !x.go && x.ids.indexOf(id) >= 0; })
      .map(function (x) {   // dentro do compressor, o "Feito" vale só para ele
        var a = x.act;
        if (a && a.t === "etapa") a = { t: "etapa", ids: a.ids.filter(function (k) { return k.split(":")[0] === id; }) };
        if (a && a.t === "rot") a = { t: "rot", keys: a.keys.filter(function (k) { return k.split(":")[1] === id; }) };
        return { t: x.t, ids: [id], d: x.d, nota: x.nota, act: a };
      });
    var h = '<a class="back" href="#">← Todos</a><div class="box">' + cartao(inf, false) + '</div>';

    if (c.novo) {
      var pend = D.c4.pendencias.filter(function (p) { return !c4St(p.id).done; }).map(function (p) { return { t: p.nome, ids: ["C4"], d: null, nota: p.resp, act: { t: "c4", id: p.id } }; });
      h += '<h2>Pendências de entrega</h2>' + lista(pend, "Nenhuma.");
    }
    h += '<h2>O que fazer neste compressor</h2>' + lista(meus, "Nada pendente.");

    // datas que vêm pela frente
    var prox = [];
    if (c.novo) {
      var st = D.c4.inicio, dh = dataHoras(inf.sim, 4000), lim = addAnos(parse(st), 1), d = dh && dh < lim ? dh : lim;
      prox.push([d, "Serviço A (4.000 h ou 1 ano da partida, em " + br(parse(st)) + ")"]);
    } else if (inf.sim && inf.sim.data8000) prox.push([inf.sim.data8000, "Serviço B (8000 h)"]);
    D.tarefas.forEach(function (t) {
      var l = t.rastrear === false || t.tipo === "leitura" ? null : rotLast(t, c);
      if (l && diff(addDays(l, t.dias), today) > 7) prox.push([addDays(l, t.dias), t.nome]);
    });
    prox.sort(function (a, b) { return a[0] - b[0]; });
    if (prox.length) h += '<h2>Próximas datas</h2><div class="box">' + prox.map(function (p) { return linha(br(p[0]), p[1]); }).join("") + '</div>';
    if ((D.manual.soCorretiva || {})["A:" + id]) h += '<h2>Confirmar</h2><div class="box">' + linha("Serviço A (4.000 h) sem registro", "A visita de junho foi só corretiva. Confirmar com a Supertec.") + '</div>';

    h += '<h2>Consultar</h2>';
    var p = !c.novo && prazos(inf);
    if (p) h += bloco("Etapas da revisão 8000 h", p.map(function (x) {
      return '<div class="it' + (x.st.done ? "" : x.cls === "idle" ? "" : " " + x.cls) + '"><span class="t">' + esc(x.e.nome) + '</span><span class="m">' + esc(x.e.resp) + ' — <b>' + (x.st.done ? "feito" + (x.st.date ? " em " + brs(parse(x.st.date)) : "") : "até " + br(x.dl)) + '</b></span><button type="button" data-etapa="' + id + ':' + x.e.id + '">' + (x.st.done ? "Desmarcar" : "Feito") + '</button></div>';
    }).join(""));
    var hist = (D.historico[id] || []).concat(D.historicoGeral || [], c.novo ? D.c4.historico : [])
      .concat(leituras(c).map(function (r) { return { d: r.data, t: "Leitura do horímetro: " + fmtN(r.horas) + " h" }; }))
      .concat((S.log || []).filter(function (x) { return x.ids && x.ids.indexOf(id) >= 0; }))
      .sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
    h += bloco("Histórico", hist.map(function (e) { return linha(br(parse(e.d)) + (e.f ? " · " + e.f : ""), e.t); }).join(""));
    var res = D.achados.filter(function (a) { return a.cmp.split(",").indexOf(id) >= 0; });
    if (res.length) h += bloco("Achados da Supertec", res.map(function (a) { return linha(achDone(a) ? "Resolvido" : "Em aberto", a.t + (a.ref ? " · " + a.ref : ""), achDone(a)); }).join(""));
    var qs = D.pecas.filter(function (q) { return q.cmp === id; });
    if (qs.length) h += bloco("Peças e propostas", qs.map(function (q) {
      var tot = q.itens.reduce(function (s, i) { return s + (i.garantia ? 0 : i.valor * i.qtd); }, 0);
      return linha("Proposta " + q.id + " · " + brl(tot) + (pecaSt(q.id, "ins").done ? " · instalada" : " · pendente"),
        q.itens.map(function (i) { return i.desc + " (cód. " + i.cod + (i.garantia ? ", garantia" : "") + ")"; }).join("; "));
    }).join(""));
    return h;
  }

  /* ---------- setor Armazém ---------- */
  var A = D.armazem;
  function arById(id) { return A.compressores.filter(function (c) { return c.id === id; })[0]; }
  function arUltima(c) { var v = S.exec["arm:prev:" + c.id] || c.ultima; return v ? parse(v) : null; }
  function arTarefas() {
    var out = [];
    A.compressores.forEach(function (c) {
      if (c.porTempo) {
        var u = arUltima(c), d = u ? addDays(u, A.sugestaoDias) : null;
        if (!d || diff(d, today) <= 30) out.push({ t: u ? "Preventiva" : "Confirmar se a revisão comprada foi executada", ids: [c.id], d: d, nota: "sem data registrada", act: { t: "rot", keys: ["arm:prev:" + c.id] } });
      }
      c.pend.forEach(function (p) {
        var k = "arm:" + p.id + ":" + c.id;
        if (!S.exec[k]) out.push({ t: p.t, ids: [c.id], d: null, act: { t: "rot", keys: [k] } });
      });
    });
    return out;
  }
  function arCartao(c, i, link) {
    var u = c.porTempo && arUltima(c);
    var txt = !c.porTempo ? "Revisão a cada 2.000 h ou 6 meses · sem leitura" : u ? "Próxima preventiva em " + br(addDays(u, A.sugestaoDias)) : "Sem data da última preventiva";
    return '<a class="cmp" style="--cc:var(--c' + (i + 1) + ')"' + (link ? ' href="#' + c.id + '"' : '') + '><b>' + c.id + '</b><span class="st muted">' + esc(c.porTempo ? "POR TEMPO" : "POR HORAS") + '</span><span class="h">' + (c.porTempo ? "" : "— h") + '</span><small>' + esc(c.nome + " · " + txt) + '</small></a>';
  }
  function setores(atual) {
    return '<nav class="tabs"><a href="#"' + (atual ? '' : ' class="on"') + '>Casa de Força</a><a href="#armazem"' + (atual ? ' class="on"' : '') + '>Armazém</a></nav>';
  }
  function telaArmazem() {
    return setores(1) + '<h2>Compressores</h2><div class="box">' + A.compressores.map(function (c, i) { return arCartao(c, i, true); }).join("") + '</div>' +
      '<h2>O que fazer</h2>' + lista(arTarefas(), "Nada pendente.");
  }
  function telaAr(c) {
    var id = c.id;
    var h = '<a class="back" href="#armazem">← Armazém</a><div class="box">' + arCartao(c, A.compressores.indexOf(c), false) + '</div>' +
      '<h2>O que fazer neste compressor</h2>' + lista(arTarefas().filter(function (x) { return x.ids[0] === id; }), "Nada pendente.") + '<h2>Consultar</h2>';
    if (c.porTempo) h += bloco("Periodicidade", linha("Sugestão: a cada 6 meses (a confirmar)", "Não há manual deste compressor na pasta."));
    else h += bloco("Plano do fabricante", A.planoParafuso.map(function (p) { return linha(p[0], p[1]); }).join(""));
    if (c.compras.length) h += bloco("Compras", c.compras.map(function (t) { return linha("", t); }).join(""));
    var hist = (S.log || []).filter(function (x) { return x.ids && x.ids.indexOf(id) >= 0; });
    if (hist.length) h += bloco("Histórico", hist.map(function (e) { return linha(br(parse(e.d)), e.t); }).join(""));
    return h + bloco("Ficha", A.ficha[id].map(function (t) { return linha("", t); }).join(""));
  }

  /* ---------- render e eventos ---------- */
  function render() {
    INF = info(); LISTA = [];
    var dias = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
    $("#hoje").textContent = dias[today.getDay()] + ", " + br(today);
    var app = $("#app"), abertos = [].map.call(app.querySelectorAll("details[open]"), function (d) { return d.dataset.k; });
    var h = location.hash.slice(1), c = cmpById(h), ar = arById(h);
    app.innerHTML = c ? telaCmp(c) : ar ? telaAr(ar) : h === "armazem" ? telaArmazem() : telaInicio();
    [].forEach.call(app.querySelectorAll("details"), function (d) { if (abertos.indexOf(d.dataset.k) >= 0) d.open = true; });
    var ult = INF.map(function (i) { return i.sim ? i.sim.leitura.data : ""; }).sort().pop();
    $("#foot").textContent = (ar || h === "armazem" ? "" : "Última leitura: " + br(parse(ult)) + ". Horas com ~ são estimativa a 24 h/dia. ") + "O que você marca fica salvo só neste aparelho.";
  }
  var antes = null, timer;
  function marcar(fn) {
    antes = JSON.stringify(S); fn(); save(); render();
    $("#toast").hidden = false; clearTimeout(timer); timer = setTimeout(function () { $("#toast").hidden = true; }, 6000);
  }
  function doAct(it) {
    var a = it.act, d = iso(today);
    if (a.t === "peca") a.ids.forEach(function (x) { var p = x.split(":"); S.pecas[p[0]] = S.pecas[p[0]] || {}; S.pecas[p[0]][p[1]] = { done: true, date: d }; });
    else if (a.t === "c4") { S.c4.itens = S.c4.itens || {}; S.c4.itens[a.id] = { done: true, date: d }; }
    else if (a.t === "etapa") a.ids.forEach(function (x) { var p = x.split(":"); setEtapa(p[0], p[1], { done: true, date: d }); });
    else if (a.t === "rot") a.keys.forEach(function (k) { S.exec[k] = d; });
    else if (a.t === "ach") S.exec["ach:" + a.id] = d;
    (S.log = S.log || []).unshift({ d: d, t: "Feito: " + it.t, ids: it.ids }); S.log = S.log.slice(0, 80);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.id === "undo") { S = Object.assign(blank(), JSON.parse(antes)); save(); $("#toast").hidden = true; render(); }
    else if (b.dataset.i) marcar(function () { doAct(LISTA[+b.dataset.i]); });
    else if (b.dataset.etapa) marcar(function () { var p = b.dataset.etapa.split(":"), f = !etapaState(p[0], p[1]).done; setEtapa(p[0], p[1], { done: f, date: f ? iso(today) : null }); });
  });
  window.addEventListener("hashchange", function () { render(); window.scrollTo(0, 0); });
  render();
})();
