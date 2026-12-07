/*
 * app.js – UI a protokol kalkulačky uzemnění DTS/ÚS (v2).
 * Veškeré výpočty jsou v calc-core.js (window.CalcCore); zde jen formulář, náhled a protokol.
 */
document.addEventListener('DOMContentLoaded', () => {
    const C = window.CalcCore;
    const CFG = C.CONFIG;
    const MONTHS_CZ = ['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'];
    const STORE_KEY = 'uzemneni-v2-form';

    // ─── DEFINICE OBRÁZKŮ ZEMNIČŮ ──────────────────────────────────
    const EARTHING_IMAGES = [
        { file: 'sloup-dvojity.png',           shape: 'pole',  system: 'KK',  label: 'Dvojitý kruhový' },
        { file: 'sloup-dvojity-pasek.png',     shape: 'pole',  system: 'KKP', label: 'Dvojitý kruhový + pásek FeZn' },
        { file: 'sloup-dvojity-tyc.png',       shape: 'pole',  system: 'KKT', label: 'Dvojitý kruhový + tyče' },
        { file: 'sloup-trojity.png',           shape: 'pole',  system: 'KKK', label: 'Trojitý kruhový' },
        { file: 'nekruhovy-dvojity.png',       shape: 'kiosk', system: 'KK',  label: 'Dvojitý obvodový' },
        { file: 'nekruhovy-dvojity-pasek.png', shape: 'kiosk', system: 'KKP', label: 'Dvojitý obvodový + pásky FeZn' },
        { file: 'nekruhovy-dvojity-tyc.png',   shape: 'kiosk', system: 'KKT', label: 'Dvojitý obvodový + tyče' }
    ];

    // ─── STAV ──────────────────────────────────────────────────────
    const $ = (id) => document.getElementById(id);
    const state = {
        dims: { pole: '', poleMaker: '0', Dbase: '', a0: '', b0: '', a1: '', b1: '', a2: '', b2: '', Lp: '', nStrips: '1', nRods: '8', etaTn: '' },
        system: null
    };
    let selectedImage = null;
    let lastResult = null;

    const measureDate = $('measure-date');
    const tsTyp = $('ts-typ');
    const picker = $('image-picker');
    const dimInputs = $('dim-inputs');

    // ─── POMOCNÉ ───────────────────────────────────────────────────
    const F = (n, d = 2) => C.fmt(n, d);
    const num = (v) => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : NaN; };
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const radioVal = (name) => { for (const r of document.getElementsByName(name)) if (r.checked) return r.value; return null; };
    const setRadio = (name, v) => { for (const r of document.getElementsByName(name)) r.checked = (r.value === v); };
    const shapeOf = (b) => C.BUILDINGS[b].shape;
    const fmtDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${+m[3]}. ${+m[2]}. ${m[1]}` : '–'; };

    // ─── ULOŽENÍ FORMULÁŘE (jen pohodlí – funguje i bez něj) ─────
    function save() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify({
                date: measureDate.value, weather: radioVal('weather'),
                rho: $('rho-measured').value, ts: tsTyp.value,
                system: selectedImage ? selectedImage.system : null, dims: state.dims,
                uvtp: $('u-vtp').value, ie: $('i-e').value,
                usEnv: radioVal('us-env'), rhoS: $('rho-s').value,
                ieCustom: $('ie-custom').checked, ieUs: $('ie-us').value
            }));
        } catch (e) { /* úložiště nedostupné */ }
    }
    function restore() {
        let s = null;
        try { s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { s = null; }
        if (!s) return;
        if (s.date) measureDate.value = s.date;
        if (s.weather) setRadio('weather', s.weather);
        if (s.rho) $('rho-measured').value = s.rho;
        if (s.ts && C.BUILDINGS[s.ts]) tsTyp.value = s.ts;
        if (s.dims) Object.assign(state.dims, s.dims);
        state.system = s.system || null;
        if (s.uvtp) $('u-vtp').value = s.uvtp;
        syncUvtp();
        if (s.usEnv) setRadio('us-env', s.usEnv);
        if (s.rhoS) $('rho-s').value = s.rhoS;
        $('ie-custom').checked = !!s.ieCustom;
        if (s.ieUs) $('ie-us').value = s.ieUs;
        $('i-e').value = String(CFG.IE_MIN); // zemní proud napevno 30 A (TST 0017)
    }


    // ─── PICKER ZEMNIČŮ ────────────────────────────────────────────
    function buildPicker() {
        picker.innerHTML = '';
        const shape = shapeOf(tsTyp.value);
        const relevant = EARTHING_IMAGES.filter((e) => e.shape === shape);
        let toSelect = null;
        relevant.forEach((entry) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'picker-card';
            if (window.PixelCovers) {
                // pixel-art náhled podle typu stavby a zemniče (pixel-covers.js)
                const cv = document.createElement('canvas');
                cv.className = 'pixel-cover';
                cv.setAttribute('aria-hidden', 'true');
                window.PixelCovers.draw(cv, tsTyp.value, entry.system);
                const lab = document.createElement('span'); lab.textContent = entry.label;
                card.append(cv, lab);
            } else {
                card.innerHTML = `<img src="images/${entry.file}" alt=""><span>${entry.label}</span>`;
            }
            card.addEventListener('click', () => selectEntry(entry, card));
            picker.appendChild(card);
            if (entry.system === state.system) toSelect = [entry, card];
        });
        if (toSelect) selectEntry(toSelect[0], toSelect[1]);
        else { selectedImage = null; dimInputs.classList.add('hidden'); dimInputs.innerHTML = ''; }
    }

    function selectEntry(entry, card) {
        if (!selectedImage || selectedImage.system !== entry.system) state.dims.custom = null; // jiný typ → tvar podle normy
        picker.querySelectorAll('.picker-card').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        selectedImage = entry;
        state.system = entry.system;
        renderDims();
        update();
    }

    function field(id, label, opts = {}) {
        const v = state.dims[id];
        return `<div class="fg"><label for="dim-${id}">${label}</label>
            <input id="dim-${id}" data-dim="${id}" type="number" step="${opts.step || 0.1}" ${opts.min != null ? `min="${opts.min}"` : ''}
                   value="${esc(v)}" placeholder="${opts.ph || ''}">${opts.hint ? `<p class="hint">${opts.hint}</p>` : ''}</div>`;
    }
    function selectField(id, label, values) {
        const v = String(state.dims[id]);
        return `<div class="fg"><label for="dim-${id}">${label}</label>
            <select id="dim-${id}" data-dim="${id}">${values.map((x) => `<option value="${x}" ${String(x) === v ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`;
    }

    // ─── DTS a ÚS jednosloupové: pata pevně 0,5 m, výběr sloupu z KL A0201.201A (informativně) ───
    const fixedBase = () => tsTyp.value === 'dts_1sloup' || tsTyp.value === 'us_1sloup';
    const chosenPole = () => (fixedBase() && state.dims.pole ? C.poleInfo(state.dims.pole, state.dims.poleMaker === '1' ? 1 : 0) : null);
    const mmToCz = (mm) => F(mm / 1000, 3).replace(/0$/, '');
    function poleText(p) {
        return p ? `sloup ${p.typ} (${p.maker}): průměr paty d₂ = ${mmToCz(p.d2)} m, hloubka založení h = ${F(p.h, 1)} m, délka ${F(p.l, 1)} m, F = ${F(p.F, 0)} kN` : '';
    }

    function renderDims() {
        const e = selectedImage;
        if (!e) return;
        const pole = e.shape === 'pole';
        let html = `<h3>🎯 Přesné hodnoty — ${e.label}</h3><div class="dim-row">`;
        if (pole && fixedBase()) {
            state.dims.Dbase = String(CFG.POLE_BASE_D);
            const opts = CFG.POLES.map((r) => `<option value="${r[0]}" ${r[0] === state.dims.pole ? 'selected' : ''}>${r[0].replace(',', ',')} – ${F(r[1][0], 1)} m / ${F(r[2], 0)} kN</option>`).join('');
            html += `<div class="fg"><label for="dim-pole">Sloup (ČEZd KL A0201.201A)</label>
                <select id="dim-pole" data-dim="pole"><option value="" ${state.dims.pole ? '' : 'selected'}>– vyber sloup –</option>${opts}</select></div>
                <div class="fg"><label for="dim-poleMaker">Výrobce</label>
                <select id="dim-poleMaker" data-dim="poleMaker">${CFG.POLE_MAKERS.map((m, i) => `<option value="${i}" ${String(i) === String(state.dims.poleMaker) ? 'selected' : ''}>${m}</option>`).join('')}</select></div>`;
            html += `</div><p class="hint">Pata pro výpočet zemniče je pevně <b>${F(CFG.POLE_BASE_D)} m</b> (kruhy 1 / 3 / 5 m → D₁ = 2,50 · D₂ = 6,50 · D₃ = 10,50 m). Sloup je uveden v modelu, schématu a protokolu.</p><div class="dim-row">`;
        } else if (pole) {
            html += field('Dbase', 'Průměr paty sloupu / základu [m]', {
                ph: 'Např. 0,5', min: 0.01,
                hint: 'Kruhy 1 / 3 / 5 m od neživých částí (D₁ = D + 2, D₂ = D₁ + 4, D₃ = D₂ + 4).'
            });
        } else {
            html += field('a0', 'Půdorys DTS a [m]', { ph: 'Např. 3,5', min: 1 })
                + field('b0', 'Půdorys DTS b [m]', { ph: 'Např. 3', min: 1 });
            html += `</div><p class="hint">Obvody 1 m a 2 m od půdorysu (hloubky 0,6 a 0,8 m) podle TST 0017 kap. 3.3.6.2.</p><div class="dim-row">`;
        }
        html += '</div>';
        if (e.system === 'KKP') {
            html += '<div class="dim-row">';
            html += field('Lp', 'Délka pásku L<sub>p</sub> [m]', { ph: 'Např. 12,5', min: 0.5 });
            if (pole) html += `<div class="fg"><label>Počet pásků</label><input type="text" value="1" disabled></div>`;
            else html += selectField('nStrips', 'Počet pásků (tab. 3.6 jen 1–2)', [1, 2]);
            html += '</div>';
        }
        if (e.system === 'KKT') {
            html += '<div class="dim-row">';
            html += selectField('nRods', 'Počet tyčí SR02 (L 1,5 m) – tab. 3.7', [4, 8, 9, 10]);
            html += field('etaTn', 'η<sub>tn</sub> – přepsat (nepovinné)', { ph: 'z grafu P1', step: 0.01, min: 0.3 });
            html += '</div>';
        }
        html += '<div class="derived" id="derived"></div>';
        dimInputs.innerHTML = html;
        dimInputs.classList.remove('hidden');
        dimInputs.querySelectorAll('[data-dim]').forEach((el) => {
            el.addEventListener('input', () => {
                state.dims[el.dataset.dim] = el.value;
                update();
                if (editor && !$('scr-model').classList.contains('hidden')) editor.refit();
            });
        });
    }

    // ─── VÝBĚR TYPU STAVBY – pixel-art dlaždice (select #ts-typ zůstává skrytý jako hodnota) ─
    function buildTsPicker() {
        const box = $('ts-picker');
        box.innerHTML = '';
        Array.from(tsTyp.options).forEach((opt) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'picker-card ts-card';
            card.dataset.ts = opt.value;
            card.setAttribute('role', 'radio');
            if (window.PixelCovers) {
                const cv = document.createElement('canvas');
                cv.className = 'pixel-cover';
                cv.setAttribute('aria-hidden', 'true');
                window.PixelCovers.draw(cv, opt.value, 'none');
                card.appendChild(cv);
            }
            const lab = document.createElement('span'); lab.textContent = opt.textContent;
            card.appendChild(lab);
            card.addEventListener('click', () => {
                if (tsTyp.value === opt.value) return;
                tsTyp.value = opt.value;
                tsTyp.dispatchEvent(new Event('change'));
            });
            box.appendChild(card);
        });
        markTs();
    }
    function markTs() {
        $('ts-picker').querySelectorAll('.ts-card').forEach((c) => {
            const on = c.dataset.ts === tsTyp.value;
            c.classList.toggle('selected', on);
            c.setAttribute('aria-checked', on ? 'true' : 'false');
        });
    }
    tsTyp.addEventListener('change', () => { state.dims.custom = null; markTs(); buildPicker(); update(); if (typeof markQuest === 'function' && current !== 'title') markQuest(current); });

    // ─── SBĚR VSTUPU ───────────────────────────────────────────────
    function readInput() {
        const d = state.dims;
        const input = {
            date: measureDate.value,
            condition: radioVal('weather'),
            applySeasonal: true, // K vždy podle data a podmínek
            rhoMode: 'M',
            rhoMeasured: num($('rho-measured').value),
            building: tsTyp.value,
            system: selectedImage ? selectedImage.system : null,
            Dbase: fixedBase() ? CFG.POLE_BASE_D : num(d.Dbase), a1: num(d.a1), b1: num(d.b1), a2: num(d.a2), b2: num(d.b2),
            a0: num(d.a0), b0: num(d.b0),
            Lp: num(d.Lp), nStrips: shapeOf(tsTyp.value) === 'pole' ? 1 : parseInt(d.nStrips, 10) || 1,
            nRods: parseInt(d.nRods, 10), etaTnOverride: num(d.etaTn),
            UvTp: parseInt($('u-vtp').value, 10), IE: currentIE(),
            usEnv: radioVal('us-env') || 'B', rhoS: num($('rho-s').value)
        };
        if (!(input.etaTnOverride > 0)) input.etaTnOverride = undefined;
        if (state.dims.custom && state.dims.custom.rings) input.custom = state.dims.custom; // atypický tvar z modelu
        // kiosk: obvody vždy 1 m a 2 m od půdorysu (norma)
        if (shapeOf(tsTyp.value) === 'kiosk' && input.a0 > 0 && input.b0 > 0) Object.assign(input, C.kioskFromFootprint(input.a0, input.b0));
        return input;
    }

    // ─── ŽIVÝ NÁHLED ───────────────────────────────────────────────
    function update() {
        save();
        const msgs = [];
        const month = measureDate.value ? parseInt(measureDate.value.slice(5, 7), 10) : (new Date().getMonth() + 1);
        const useK = true;
        const k = C.seasonalK(month, radioVal('weather'));
        $('out-k').textContent = useK ? `${F(k)} (${MONTHS_CZ[month - 1]})` : 'nepoužit';

        const input = readInput();
        lastResult = null;
        const outRho = $('out-rho'), outR = $('out-r');
        outRho.textContent = '–'; outR.textContent = '–'; outR.className = '';

        // rezistivita samostatně (aby byla vidět i bez zemniče)
        let res = null;
        try {
            const ropt = { applySeasonal: useK, month, condition: input.condition };
            res = C.resistivityMeasured(input.rhoMeasured, ropt);
            outRho.textContent = `${F(C.r1(res.rhoVyp), 1)} Ω·m`;
        } catch (e) { /* neúplná rezistivita */ }

        // odvozené rozměry

        if (res && input.system) {
            try {
                const r = C.computeAll(input);
                lastResult = { r, input };
                const ok = r.assessment.ok;
                outR.textContent = `${F(r.earthing.R)} Ω – ${ok ? 'VYHOVUJE' : 'NEVYHOVUJE'}`;
                outR.className = ok ? 'ok' : 'fail';
                r.warnings.forEach((w) => msgs.push(['warn', w]));
            } catch (e) {
                if (e.userError) msgs.push(['err', e.message]); else { msgs.push(['err', 'Chyba výpočtu: ' + e.message]); console.error(e); }
            }
        } else if (res) {
            res.warnings.forEach((w) => msgs.push(['warn', w]));
        }
        const der = $('derived');
        if (der && selectedImage) der.innerHTML = derivedHTML(input, res);
        $('live-msgs').innerHTML = msgs.map(([c, t]) => `<div class="msg ${c}">${esc(t)}</div>`).join('');
        if (typeof editor !== 'undefined' && editor && !$('scr-model').classList.contains('hidden')) editor.render();
    }

    function derivedHTML(input, res) {
        const e = selectedImage, out = [];
        try {
            if (state.dims.custom && lastResult) {
                lastResult.r.earthing.steps.filter((s) => /^D\d$/.test(s.key) && s.custom).forEach((s) => out.push(`${s.key.replace('D', '')}. obvod (atyp): S <b>${F(s.S)} m²</b> → D<sub>ekv</sub> <b>${F(s.value)} m</b>`));
                return out.join(' · ');
            }
            if (fixedBase()) out.push(chosenPole() ? `<b>${esc(poleText(chosenPole()))}</b>` : '<b>Vyber sloup</b> – bez něj nelze vygenerovat protokol');
            if (e.shape === 'pole' && input.Dbase > 0) {
                const g = C.poleGeometry(input.Dbase);
                out.push(`D₁ = <b>${F(g.D1)} m</b> (z 0,6)`, `D₂ = <b>${F(g.D2)} m</b> (z 0,8)`);
                if (e.system === 'KKK') out.push(`D₃ = <b>${F(g.D3)} m</b> (z 1,0)`);
            }
            if (e.shape === 'kiosk' && input.a1 > 0 && input.b1 > 0 && input.a2 > 0 && input.b2 > 0) {
                out.push(`náhradní D₁ = <b>${F(C.Deq(input.a1, input.b1))} m</b>`, `D₂ = <b>${F(C.Deq(input.a2, input.b2))} m</b> (3-7)`);
            }
            if (e.system === 'KKT' && res) {
                const r = C.computeEarthing(Object.assign({}, input, { rho: C.r1(res.rhoVyp) }));
                const sa = r.steps.find((s) => s.key === 'a'), st = r.steps.find((s) => s.key === 'Rtn');
                const g = C.etaTn(sa.n, sa.aL);
                out.push(`a = <b>${F(sa.value)} m</b>, a/L = <b>${F(sa.aL)}</b>`, `η<sub>tn</sub> z grafu P1 ≈ <b>${F(g.value)}</b>${st.manual ? ` (použito ručně: <b>${F(st.eta)}</b>)` : ''}`);
            }
        } catch (err) { /* neúplné rozměry */ }
        return out.join(' · ');
    }

    function modelName(m, inconclusive) {
        if (inconclusive) return 'homogenní (měření neprůkazné)';
        return m === 'HoL' ? 'HoL' : m === 'LoH' ? 'LoH' : 'homogenní';
    }

    ['input', 'change'].forEach((ev) => {
        [measureDate, $('rho-measured'), $('u-vtp'), $('i-e')].forEach((el) => el.addEventListener(ev, update));
    });
    document.getElementsByName('weather').forEach((r) => r.addEventListener('change', update));

    // ═══════════════════════════════════════════════════════════════
    //  PROTOKOL
    // ═══════════════════════════════════════════════════════════════
    const T = (n, d = 2) => (+n).toFixed(d).replace('-', '-').replace('.', '{,}');
    const tex = (latex) => {
        try { return window.katex.renderToString(latex, { displayMode: true, throwOnError: false }); }
        catch (e) { return `<div style="color:red">Chyba vzorce: ${esc(e.message)}</div>`; }
    };
    const texInline = (latex) => {
        try { return window.katex.renderToString(latex, { displayMode: false, throwOnError: false }); }
        catch (e) { return esc(latex); }
    };
    const aligned = (lines) => `\\begin{aligned}${lines.join(' \\\\[1ex] ')}\\end{aligned}`;
    const section = (title, latex, note) => `<div class="calc-section"><h4>${title}</h4>
        <div class="formula-block" style="padding:0.2rem 1rem;">${tex(latex)}</div>${note ? `<p class="legend-note">${note}</p>` : ''}</div>`;

    function rhoHTML(res) {
        const x = res.rows[0];
        const rhoV = C.r1(res.rhoVyp);
        let html = `<div class="proto-h">1. Výpočtová rezistivita půdy</div>`;
        if (res.applySeasonal) {
            html += `<div class="formula-block" style="padding:0.2rem 1rem;">${tex(
                `\\rho_{vyp} = \\rho \\cdot K = ${T(x.measured, 1)} \\cdot ${T(res.K)} = \\mathbf{${T(rhoV, 1)}\\,\\Omega m}`
            )}</div><p class="legend-note">ρ = ${F(x.measured, 1)} Ω·m – naměřená rezistivita půdy; K = ${F(res.K)} – koeficient počasí (PNE 33 0000-1 ed.7 čl. 6.3.2.2, obr. č. 2).</p>`;
        } else {
            html += `<div class="formula-block" style="padding:0.2rem 1rem;">${tex(
                `\\rho_{vyp} = \\rho = \\mathbf{${T(rhoV, 1)}\\,\\Omega m}`
            )}</div><p class="legend-note">Naměřená rezistivita půdy; koeficient počasí K nebyl použit.</p>`;
        }
        return html;
    }

    function stepsHTML(e, shape, system) {
        const pole = shape === 'pole';
        const o = pole ? 'k' : 'o';
        const N = { R1: `R_{${o}1}`, R2: `R_{${o}2}`, R3: `R_{${o}3}`, ROO: `R_{${o}${o}}`, ROOO: `R_{${o}${o}${o}}`,
            ROP: `R_{${o}${o}p}`, ROT: `R_{${o}${o}t}` };
        const ord = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
        let i = 0;
        const L = () => ord[i++] + ')';
        const rho = (s) => T(s.rho, 1);
        const st = {};
        e.steps.forEach((s) => { st[s.key] = s; });
        const nStr = st.Rp ? st.ROP.n : 0;
        if (st.Rp) { N.Rp = nStr > 1 ? 'R_{p1}' : 'R_{p}'; N.Rpn = `R_{p${nStr}}`; }
        if (st.Rt) { N.Rt = 'R_{t}'; N.Rtn = `R_{t${st.Rtn.n}}`; }
        const ring = (s, idx, name) => section(
            `${L()} zemní odpor ${idx}. ${pole ? 'kruhového' : 'obvodového'} zemniče (${name.replace(/[{}_]/g, '')}) – dle vztahu (3-4)`,
            aligned([
                `${name} &= \\frac{\\rho_{vyp}}{2\\pi^2 D} \\left( \\ln\\frac{8D}{d} + \\ln\\frac{\\pi D}{2z} \\right)`,
                `&= \\frac{${rho(s)}}{2\\pi^2 \\cdot ${T(s.D)}} \\left( \\ln\\frac{8 \\cdot ${T(s.D)}}{${T(s.d, 3)}} + \\ln\\frac{\\pi \\cdot ${T(s.D)}}{2 \\cdot ${T(s.z, 1)}} \\right)`,
                `&= \\mathbf{${T(s.value)}\\,\\Omega}`
            ]),
            `D = <strong>${F(s.D)} m</strong>${pole && !atyp ? '' : ' (náhradní průměr dle 3-7)'} &nbsp; d = ${F(s.d, 3)} m (pásek FeZn 30×4, polovina šířky – čl. 3.3.2) &nbsp; z = ${F(s.z, 1)} m`
        );
        const par = (title, name, a, b, s, note, eta) => section(title, aligned([
            `${name} &= \\frac{${a} \\cdot ${b}}{${a} + ${b}} \\cdot \\frac{1}{${eta}}`,
            `&= \\frac{${T(s.R1)} \\cdot ${T(s.R2)}}{${T(s.R1)} + ${T(s.R2)}} \\cdot \\frac{1}{${T(s.eta)}}`,
            `&= \\mathbf{${T(s.value)}\\,\\Omega}`
        ]), note);

        let html = '';
        ['D1', 'D2', 'D3'].forEach((k, j) => {
            const s = st[k];
            if (!s) return;
            if (s.custom) {
                html += section(`${L()} náhradní průměr ${j + 1}. obvodu (atypický tvar) – dle čl. 3.3.1, vztah (3-7)`,
                    `D_{${j + 1}} = \\sqrt{\\frac{4 \\cdot S}{\\pi}} = \\sqrt{\\frac{4 \\cdot ${T(s.S)}}{\\pi}} = \\mathbf{${T(s.value)}\\,m}`,
                    `Plocha S = ${F(s.S)} m² z modelu (${s.n} bodů), délka obvodu ${F(s.perimeter, 1)} m, nejmenší vzdálenost od ${pole ? 'paty' : 'půdorysu'} ${F(s.clearance)} m.`);
            } else {
                html += section(`${L()} náhradní průměr ${j + 1}. obvodu – dle vztahu (3-7)`,
                    `D_{${j + 1}} = \\sqrt{\\frac{4 \\cdot a \\cdot b}{\\pi}} = \\sqrt{\\frac{4 \\cdot ${T(s.a)} \\cdot ${T(s.b)}}{\\pi}} = \\mathbf{${T(s.value)}\\,m}`,
                    `Obvod ${F(s.a)} × ${F(s.b)} m (čl. 3.3.1).`);
            }
        });
        const atyp = !!st.D1 && !!st.D1.custom;
        html += ring(st.R1, 1, N.R1) + ring(st.R2, 2, N.R2);
        html += par(`${L()} zemní odpor dvojitého ${pole ? 'kruhového' : 'obvodového'} zemniče – dle vztahu (3-12)`,
            N.ROO, N.R1, N.R2, st.ROO,
            `η<sub>OO</sub> – koef. využití dvou obvodových zemničů dle tab. 3.5: ${st.ROO.circle ? 'dva kruhové obvodové zemniče → <strong>0,77</strong>' : 'dva nekruhové obvodové zemniče → <strong>0,69</strong>'}`, '\\eta_{OO}');
        if (st.R3) {
            html += ring(st.R3, 3, N.R3);
            html += par(`${L()} zemní odpor trojitého kruhového zemniče – dle vztahu (3-13)`, N.ROOO, N.ROO, N.R3, st.ROOO,
                'η<sub>KKK</sub> – koef. využití tří kruhových zemničů dle odst. 3.4.4 → <strong>0,68</strong>', '\\eta_{KKK}');
        }
        if (st.Rp) {
            const s = st.Rp;
            html += section(`${L()} zemní odpor páskového zemniče FeZn – dle vztahu (3-3)`, aligned([
                `${N.Rp} &= \\frac{\\rho_{vyp}}{2\\pi L} \\left( \\ln\\frac{2L}{d} + \\ln\\frac{L}{2z} \\right)`,
                `&= \\frac{${rho(s)}}{2\\pi \\cdot ${T(s.L)}} \\left( \\ln\\frac{2 \\cdot ${T(s.L)}}{${T(s.d, 3)}} + \\ln\\frac{${T(s.L)}}{2 \\cdot ${T(s.z, 1)}} \\right)`,
                `&= \\mathbf{${T(s.value)}\\,\\Omega}`
            ]), `L = <strong>${F(s.L)} m</strong> &nbsp; d = ${F(s.d, 3)} m &nbsp; z = ${F(s.z, 1)} m`);
            if (st.Rpn) {
                const p = st.Rpn;
                html += section(`${L()} zemní odpor ${p.n} pásků – dle vztahu (3-9)`, aligned([
                    `${N.Rpn} &= \\frac{${N.Rp}}{n} \\cdot \\frac{1}{\\eta_{pn}} = \\frac{${T(p.Rp)}}{${p.n}} \\cdot \\frac{1}{${T(p.eta)}} = \\mathbf{${T(p.value)}\\,\\Omega}`
                ]), `η<sub>pn</sub> – koef. využití prostých páskových zemničů dle tab. 3.4: ${p.n} pásky (úhel 180°) → <strong>${F(p.eta)}</strong>`);
            }
            html += par(`${L()} kombinace obvodového zemniče doplněného o výběhové pásky – dle vztahu (3-14)`,
                N.ROP, N.ROO, nStr > 1 ? N.Rpn : N.Rp, st.ROP,
                `η<sub>OP</sub> – koef. využití obvodového zemniče doplněného o výběhové pásky dle tab. 3.6: ${nStr} ${nStr > 1 ? 'pásky' : 'pásek'} → <strong>${F(st.ROP.eta)}</strong>`, '\\eta_{OP}');
        }
        if (st.Rt) {
            const s = st.Rt, a = st.a, t = st.Rtn;
            html += section(`${L()} zemní odpor jedné tyče SR02 – dle vztahu (3-5)`, aligned([
                `${N.Rt} &= \\frac{\\rho_{vyp}}{2\\pi L} \\ln\\frac{4L}{d} = \\frac{${rho(s)}}{2\\pi \\cdot ${T(s.L, 1)}} \\ln\\frac{4 \\cdot ${T(s.L, 1)}}{${T(s.d, 3)}}`,
                `&= \\mathbf{${T(s.value)}\\,\\Omega}`
            ]), `L = ${F(s.L, 1)} m &nbsp; d = ${F(s.d, 3)} m (tyč T 30×30 mm – d dle čl. 3.3.2)`);
            html += section(`${L()} vzdálenost sousedních tyčí – dle vztahu (3-11)`, aligned([
                `\\varphi &= \\frac{360^\\circ}{n} = \\frac{360^\\circ}{${a.n}} = ${T(360 / a.n, 1)}^\\circ`,
                `a &= R \\cdot \\sqrt{2 - 2\\cos\\varphi}`,
                `&= ${T(a.Rad, 3)} \\cdot \\sqrt{2 - 2\\cos ${T(360 / a.n, 1)}^\\circ} = \\mathbf{${T(a.value)}\\,m}`,
                `a/L &= ${T(a.value)} / 1{,}5 = \\mathbf{${T(a.aL)}}`
            ]), `R = D₂/2 = ${F(a.Rad, 3)} m – poloměr ${pole ? 'vnějšího kruhu' : 'náhradního kruhu vnějšího obvodu (R = D/2 dle čl. 3.4.2)'}, na kterém jsou tyče.`);
            html += section(`${L()} zemní odpor ${t.n} tyčí – dle vztahu (3-10)`, aligned([
                `${N.Rtn} &= \\frac{${N.Rt}}{n} \\cdot \\frac{1}{\\eta_{tn}} = \\frac{${T(t.Rt)}}{${t.n}} \\cdot \\frac{1}{${T(t.eta)}} = \\mathbf{${T(t.value)}\\,\\Omega}`
            ]), t.manual
                ? `η<sub>tn</sub> = <strong>${F(t.eta)}</strong> – <strong>zadáno ručně</strong> (graf P1 by dal ≈ ${F(C.etaTn(t.n, t.aL).value)}).`
                : `η<sub>tn</sub> = <strong>${F(t.eta)}</strong> – odečteno z grafu P1 (příloha A) pro n = ${t.n}, a/L = ${F(t.aL)}.`);
            html += par(`${L()} výsledný zemní odpor – kombinace obvodového zemniče a tyčí – dle vztahu (3-15)`,
                N.ROT, N.ROO, N.Rtn, st.ROT,
                `η<sub>OT</sub> – koef. využití obvodového zemniče doplněného o tyčové zemniče dle tab. 3.7: ${st.ROT.n === 4 ? '4 tyče → <strong>0,74</strong>' : '8–10 tyčí → <strong>0,66</strong>'}`, '\\eta_{OT}');
        }
        return html;
    }

    function assessHTML(a) {
        let html = '<ul class="check-list">';
        a.checks.forEach((c) => {
            if (c.key === 'rtmax') {
                html += `<li>${c.ok ? '✅' : '❌'} ${texInline(`R_{tMAX} = ${T(c.factor, c.factor % 1 ? 1 : 0)} \\cdot \\frac{U_{vTp}}{I_{RES}} = ${T(c.factor, c.factor % 1 ? 1 : 0)} \\cdot \\frac{${c.UvTp}}{${T(c.IE, c.IE % 1 ? 1 : 0)}} = ${T(c.max)}\\,\\Omega`)}
                    → R = <strong>${F(c.R)} Ω</strong> ${c.ok ? '≤' : '>'} ${F(c.max)} Ω → <strong>${c.ok ? 'VYHOVUJE' : 'NEVYHOVUJE'}</strong>
                    <div class="ref">${esc(c.clause)}. U<sub>vTp</sub> = ${c.UvTp} V (${c.UvTp === 75 ? 'oblast A – DTS se společným uzemněním vn a nn' : 'oblast B'}), I<sub>RES</sub> = ${F(c.IE, 0)} A${c.IE > CFG.IE_MIN ? ' (skutečný proud vyšší než 30 A)' : ' (TST 0017 kap. 3.2.6.2)'}.</div></li>`;
            } else if (c.key === 'us') {
                html += `<li>${c.ok ? '✅' : '❌'} ${texInline(`R_{E,max} = k \\cdot \\frac{U_{vTp}}{I_E} = ${T(c.k, c.k % 1 ? 1 : 0)} \\cdot \\frac{${T(c.UvTp, c.UvTp % 1 ? 1 : 0)}}{${T(c.IE, c.IE % 1 ? 1 : 0)}} = ${T(c.max)}\\,\\Omega`)}
                    → R = <strong>${F(c.R)} Ω</strong> ${c.ok ? '≤' : '>'} ${F(c.max)} Ω → <strong>${c.ok ? 'VYHOVUJE' : 'NEVYHOVUJE'}</strong>
                    <div class="ref">PNE 33 0000-1 ed.7 čl. 3.4.3.1.2 c); ČEZd TST 0017r00 kap. 3.2.6.2. k = ${F(c.k, 1)} (${c.k === 7.5 ? 'tři' : 'dva'} ekvipotenciální kruhy), U<sub>vTp</sub> = ${F(c.UvTp, c.UvTp % 1 ? 1 : 0)} V – prostředí ${envText(c.env)} (${esc(c.uvtpClause || '')}), I<sub>E</sub> = ${F(c.IE, 0)} A${c.IE > CFG.IE_MIN ? ' (skutečný proud vyšší než 30 A)' : ''}.</div></li>`;
            } else if (c.key === 'uvt') {
                const kr = c.krho !== 1 ? ` \\cdot ${T(c.krho)}` : '';
                const rat = c.ratio !== 1 ? ` \\cdot \\frac{${T(c.R)}}{${T(c.Rkr)}}` : '';
                html += `<li>${c.ok ? '✅' : '❌'} ${texInline(`U_{vT} = k_{kr}${c.krho !== 1 ? ' \\cdot k_{\\rho 1}' : ''} \\cdot \\rho_1 \\cdot I_{RES}${c.ratio !== 1 ? ' \\cdot \\frac{R_t}{R_{t,kr}}' : ''} = ${T(c.kkr, 3)}${kr} \\cdot ${T(c.rho1, 1)} \\cdot ${T(c.IE, c.IE % 1 ? 1 : 0)}${rat} = ${T(c.UvT, 1)}\\,\\mathrm{V}`)}
                    → U<sub>vT</sub> = <strong>${F(c.UvT, 1)} V</strong> ${c.ok ? '<' : '≥'} U<sub>vTp</sub> = ${F(c.UvTp, c.UvTp % 1 ? 1 : 0)} V → <strong>${c.ok ? 'VYHOVUJE' : 'NEVYHOVUJE'}</strong>
                    <div class="ref">${esc(c.clause)}. k<sub>kr</sub> = ${F(c.kkr, 3)} (${c.nRings} ekvipotenciální kruhy), ρ<sub>1</sub> = naměřená rezistivita (rozteč 1 m, bez koeficientu K)${c.rho3 ? `, ρ<sub>3</sub> = ${F(c.rho3, 1)} Ω·m → k<sub>ρ1</sub> = ${F(c.krho)} (vzorec 16)` : ', k<sub>ρ1</sub> = 1 (měří se jen rozteč 1 m)'}${c.ratio !== 1 ? `, R<sub>t,kr</sub> = ${F(c.Rkr)} Ω (jen kruhy)` : ''}. I<sub>RES</sub> = ${F(c.IE, c.IE % 1 ? 1 : 0)} A${c.IE > CFG.IE_MIN ? ' (zadaný skutečný proud vyšší než 30 A)' : ' (ČEZd TST 0017 kap. 3.2.6.2)'}. Max. rezistivita pro ${c.nRings} kruhy a ${F(c.UvTp, c.UvTp % 1 ? 1 : 0)} V: ρ<sub>1max</sub> = ${c.rho1max} Ω·m (tab. 7.1).</div></li>`;
            }
        });
        if (a.hint3) html += `<li class="hint3">💡 Se 2 kruhy uzemnění nevyhovuje – podle PNE 33 3301-1 ed.2 čl. 7.2.2 se prioritně použijí 3 ekvipotenciální kruhy.</li>`;
        return html + '</ul>';
    }

    // ─── VÝKOPY A VEGETACE (karty v pravém sloupci protokolu) ─────
    const cm = (z) => Math.round(z * 100);
    const prurez = (z) => `${cm(CFG.TRENCH.WIDTH)}×${cm(z)} cm`;
    function trenchRows(t) {
        const isRing = (l) => /^\d\. (kruh|obvod)/.test(l);
        const nRings = t.segments.filter((x) => isRing(x.label)).length;
        const pos = nRings === 3 ? ['vnitřní', 'střední', 'vnější'] : ['vnitřní', 'vnější'];
        let ring = 0;
        return t.segments.map((s) => {
            let name = s.label;
            if (isRing(s.label)) { name = `Výkop (${ring + 1}) – ${pos[ring]} ${/obvod/.test(s.label) ? 'obvod' : 'kruh'}${/atyp/.test(s.label) ? ' (atyp)' : ''}`; ring++; }
            else if (/^Výběhový pásek/.test(s.label)) name = `Výkop (P) – ${s.label.replace('Výběhový pásek', 'pásek')}`;
            return { name, L: s.L, z: s.z };
        });
    }
    function trenchCards(t) {
        const rows = trenchRows(t);
        const W = CFG.TRENCH.WIDTH, X = CFG.TRENCH.EXTRA;
        const zs = [...new Set(rows.map((r) => r.z))].sort((a, b) => a - b);
        let vykopy = `<div class="card-p"><div class="card-title"><canvas data-icon="probe" aria-hidden="true"></canvas>Délka výkopů</div>
            <table class="nice-table"><thead><tr><th>Popis výkopu</th><th>Délka</th><th>Průřez (Š×H)</th></tr></thead><tbody>`;
        rows.forEach((r) => { vykopy += `<tr><td class="l">${esc(r.name)}</td><td>${F(r.L)} m</td><td>${prurez(r.z)}</td></tr>`; });
        vykopy += `</tbody><tfoot><tr><td class="l">Celkem</td><td>${F(t.total.L)} m</td><td></td></tr></tfoot></table>
            <p class="card-note">Průřezy: ${zs.map((z, i) => `z = ${F(z)} m → ${prurez(z)}`).join(' │ ')} │ pásek FeZn 30×4 mm${t.nRods ? ` │ tyče SR02 ${t.nRods} ks ze dna vnějšího výkopu` : ''}. Hloubky dle ČEZd TST 0017 kap. 3.2.6.2 a PNE 33 0000-1 čl. 3.4.3.1.2. Propojení na ${CFG.TRENCH.N_CONNECT} místech${t.segments.some((s) => /vlevo a vpravo/.test(s.label)) ? ' (vlevo a vpravo od paty přes všechny kruhy, nahoře a dole jen mezi kruhy)' : ''}.</p></div>`;
        let above = 0, outside = 0;
        let veg = `<div class="card-p"><div class="card-title"><canvas data-icon="ring" aria-hidden="true"></canvas>Obnova vegetační plochy (zeleň)</div>
            <table class="nice-table"><thead><tr><th>Oblast</th><th>Plocha</th><th>Výpočet</th></tr></thead><tbody>`;
        zs.forEach((z) => {
            const L = rows.filter((r) => r.z === z).reduce((a, r) => a + r.L, 0);
            const A1 = L * W, A2 = L * (z + W + X);
            above += A1; outside += A2;
            veg += `<tr class="grp"><td colspan="3">Podle průřezu ${prurez(z)}</td></tr>
                <tr><td>Nad výkopem</td><td class="b">${F(A1)} m²</td><td class="calc">${F(L)} m × ${F(W)} m</td></tr>
                <tr><td>Mimo výkop</td><td class="b">${F(A2)} m²</td><td class="calc">${F(L)} m × (${F(z)} + ${F(W)} + ${F(X)}) m</td></tr>`;
        });
        veg += `</tbody><tfoot><tr><td>Celkem nad výkopem</td><td class="b">${F(above)} m²</td><td></td></tr>
                <tr><td>Celkem mimo výkop</td><td class="b">${F(outside)} m²</td><td></td></tr>
                <tr class="total"><td>Celkem</td><td class="b">${F(above + outside)} m²</td><td></td></tr></tfoot></table>
            <p class="card-note">Nad výkopem: přímé narušení vegetace šířkou výkopu │ Mimo výkop: oblast shození zeminy (hloubka výkopu + šířka výkopu + ${F(X)} m). Křížení výkopů se neodečítá.</p></div>`;
        return [vykopy, veg];
    }

    // ─── SVG SCHÉMA (protokol) ─────────────────────────────────────
    function schemaSVG(r, input) {
        const g = r.earthing.geometry, sys = input.system, Z = CFG.Z;
        const pole = g.shape === 'pole', ME = window.ModelEditor;
        // obvody v souřadnicích SVG (y dolů)
        const rings = [];
        if (g.custom) g.custom.forEach((pts) => rings.push({ type: 'poly', pts: pts.map(([x, y]) => [x, -y]) }));
        else if (pole) { rings.push({ type: 'circle', r: g.D1 / 2 }, { type: 'circle', r: g.D2 / 2 }); if (sys === 'KKK') rings.push({ type: 'circle', r: g.D3 / 2 }); }
        else rings.push({ type: 'rect', a: g.a1, b: g.b1 }, { type: 'rect', a: g.a2, b: g.b2 });
        const a0 = pole ? g.Dbase : (input.a0 > 0 ? input.a0 : g.a1 - 2), b0 = pole ? g.Dbase : (input.b0 > 0 ? input.b0 : g.b1 - 2);
        const bbox = (rg) => rg.type === 'circle' ? [-rg.r, -rg.r, rg.r, rg.r] : rg.type === 'rect' ? [-rg.a / 2, -rg.b / 2, rg.a / 2, rg.b / 2]
            : [Math.min(...rg.pts.map((p) => p[0])), Math.min(...rg.pts.map((p) => p[1])), Math.max(...rg.pts.map((p) => p[0])), Math.max(...rg.pts.map((p) => p[1]))];
        const ob = bbox(rings[rings.length - 1]);
        // průsečík paprsku z počátku (směr dx,dy) s obvodem
        const hit = (rg, dx, dy) => {
            if (rg.type === 'circle') return rg.r;
            if (rg.type === 'rect') return Math.min(rg.a / 2 / Math.max(Math.abs(dx), 1e-9), rg.b / 2 / Math.max(Math.abs(dy), 1e-9));
            let best = 0; const P = rg.pts;
            for (let i = 0; i < P.length; i++) {
                const A = P[i], B = P[(i + 1) % P.length], ex = B[0] - A[0], ey = B[1] - A[1], den = dx * ey - dy * ex;
                if (Math.abs(den) < 1e-12) continue;
                const t = (A[0] * ey - A[1] * ex) / den, u = (A[0] * dy - A[1] * dx) / den;
                if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
            }
            return best;
        };
        // pásky (dlouhý pásek zkráceně se značkou přerušení)
        const outerRing = rings[Math.min(1, rings.length - 1)];
        const stripStart = hit(outerRing, 1, 0), stripStartNeg = -hit(outerRing, -1, 0);
        const extOut = Math.max(ob[2], -ob[0]);
        const cut = Math.max(2.5, extOut * 0.9), vis = (L) => (L <= cut ? L : cut + (L - cut) * 0.18);
        const strips = sys === 'KKP' ? [[stripStart, 1]].concat(!pole && g.nStrips > 1 ? [[stripStartNeg, -1]] : []) : [];
        const Lv = strips.length ? vis(g.Lp) : 0;
        let x0 = Math.min(ob[0], strips.some((s) => s[1] < 0) ? stripStartNeg - Lv : ob[0]);
        let x1 = Math.max(ob[2], strips.length ? stripStart + Lv : ob[2]);
        const span = Math.max(x1 - x0, ob[3] - ob[1]);
        const fs = span / 21, sw = span / 280;
        const labW = fs * 12.5;                      // místo vpravo pro popisky výkopů
        const pl = chosenPole();
        const legRows = 2 + (sys === 'KKT' ? 1 : 0);   // pás, (tyče), DTS / ÚS
        // popisky výkopů vpravo: když vpravo vede pásek, celý sloupec popisků nad osu (nic se nekříží s páskem)
        const labBottom = ob[1] + fs * (0.6 + (rings.length - 1) * 2.3 + 1.3);
        const labShift = strips.length && labBottom > -fs * 0.8 ? labBottom + fs * 0.8 : 0;
        const topM = fs * (1.6 + legRows * 1.1) + labShift;
        // řetězová kóta: když se popisek nevejde do úseku, vzdálenosti se vypíší pod kótou
        const chainXs = g.custom ? [] : [pole ? g.Dbase / 2 : a0 / 2].concat(rings.map((rg) => (rg.type === 'circle' ? rg.r : rg.a / 2)));
        const chainNarrow = chainXs.some((x, i) => i && (x - chainXs[i - 1]) < fs * 0.8 * 0.55 * 7);
        const botM = fs * 6.2;
        const vb = [x0 - fs * 6.5, ob[1] - topM, (x1 - x0) + fs * 6.5 + labW, (ob[3] - ob[1]) + topM + botM];
        const E = [];
        const T = (x, y, txt, o = {}) => E.push(`<text x="${x.toFixed(3)}" y="${y.toFixed(3)}" font-size="${((o.k || 1) * fs).toFixed(3)}" text-anchor="${o.a || 'start'}"${o.cls ? ` class="${o.cls}"` : ''}>${txt}</text>`);
        const Ln = (xa, ya, xb, yb, cls) => E.push(`<line class="${cls}" x1="${xa.toFixed(3)}" y1="${ya.toFixed(3)}" x2="${xb.toFixed(3)}" y2="${yb.toFixed(3)}"/>`);
        // osy
        Ln(ob[0] - fs * 1.2, 0, Math.max(ob[2], x1) + fs * 0.6, 0, 'axis'); Ln(0, ob[1] - fs * 1.2, 0, ob[3] + fs * 1.2, 'axis');
        // propojení na 4 místech – u kruhů: vlevo a vpravo celé (přes patu), nahoře a dole jen mezi kruhy
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
            const from = pole ? (dx ? 0 : hit(rings[0], dx, dy)) : (dx ? a0 / 2 : b0 / 2);
            const to = hit(rings[rings.length - 1], dx, dy);
            Ln(dx * from, dy * from, dx * to, dy * to, 'conn');
        });
        // obvody (čárkovaně)
        rings.forEach((rg) => {
            if (rg.type === 'circle') E.push(`<circle class="ze" cx="0" cy="0" r="${rg.r}"/>`);
            else if (rg.type === 'rect') E.push(`<rect class="ze" x="${-rg.a / 2}" y="${-rg.b / 2}" width="${rg.a}" height="${rg.b}"/>`);
            else E.push(`<polygon class="ze" points="${rg.pts.map((p) => p.map((v) => v.toFixed(3)).join(',')).join(' ')}"/>`);
        });
        // pásky
        strips.forEach(([st, dir]) => {
            const end = st + dir * Lv;
            Ln(st, 0, end, 0, 'ze strip');
            if (g.Lp > cut) { const bx = st + dir * cut * 0.75; E.push(`<rect x="${(bx - fs * 0.35).toFixed(3)}" y="${(-fs * 0.5).toFixed(3)}" width="${(fs * 0.7).toFixed(3)}" height="${fs.toFixed(3)}" fill="#fff"/>`); Ln(bx - fs * 0.45, fs * 0.4, bx - fs * 0.05, -fs * 0.4, 'brk'); Ln(bx + fs * 0.05, fs * 0.4, bx + fs * 0.45, -fs * 0.4, 'brk'); }
        });
        // DTS / pata – u zvoleného sloupu jen čtverec o velikosti paty sloupu d₂ (výpočet dál s patou 0,5 m)
        const sq = pl ? pl.d2 / 1000 : a0;
        if (pole) {
            E.push(`<rect class="dts" x="${-sq / 2}" y="${-sq / 2}" width="${sq}" height="${sq}"/>`);
            if (input.building.includes('stozar')) { Ln(-a0 / 2, -b0 / 2, a0 / 2, b0 / 2, 'dtsx'); Ln(a0 / 2, -b0 / 2, -a0 / 2, b0 / 2, 'dtsx'); }
            else if (!chosenPole()) E.push(`<circle class="dtsc" cx="0" cy="0" r="${a0 * 0.32}"/>`);
        } else E.push(`<rect class="dts" x="${-a0 / 2}" y="${-b0 / 2}" width="${a0}" height="${b0}"/>`);
        // kiosk: označení uvnitř půdorysu, rozměry v legendě (nic nekříží obvody ani popisky)
        if (!pole) T(0, fs * 0.3, 'DTS', { a: 'middle', k: Math.min(0.85, a0 / fs / 2.4), cls: 'bold' });
        const dim = (xa, ya, xb, yb, txt, vertical) => {
            Ln(xa, ya, xb, yb, 'dim');
            const t = fs * 0.35;
            if (vertical) { Ln(xa - t, ya, xa + t, ya, 'dim'); Ln(xb - t, yb, xb + t, yb, 'dim'); T(xa - fs * 0.4, (ya + yb) / 2 - fs * 0.45, txt, { a: 'end', k: 0.8, cls: 'dimt' }); }
            else { Ln(xa, ya - t, xa, ya + t, 'dim'); Ln(xb, yb - t, xb, yb + t, 'dim'); T((xa + xb) / 2, ya - fs * 0.35, txt, { a: 'middle', k: 0.8, cls: 'dimt' }); }
        };
        // řetězová kóta vzdáleností od DTS (vlevo pod osou)
        if (!g.custom) {
            const xs = chainXs;
            const yc = ob[3] + fs * 1.6;
            xs.forEach((x, i) => { Ln(-x, (i ? 0 : b0 / 2), -x, yc + fs * 0.3, 'ext'); });
            for (let i = 1; i < xs.length; i++) dim(-xs[i], yc, -xs[i - 1], yc, chainNarrow ? '' : `${F(xs[i] - xs[i - 1])} m`);
            const who = (pole ? 'paty ' : 'půdorysu ') + (input.building.startsWith('us_') ? 'ÚS' : 'DTS');
            const list = xs.slice(1).map((x, i) => `${F(x - xs[i])} m`).join(' + ');
            T(-xs[xs.length - 1], yc + fs * 1.25, chainNarrow ? `vzdálenost od ${who}: ${list}` : `vzdálenost od ${who}`, { k: 0.7, cls: chainNarrow ? '' : 'muted' });
        }
        // průměry (Ø) – vlevo dole
        // vodorovné vynášecí čáry nad osou vlevo – nekříží kóty pod osou ani popisky výkopů
        rings.forEach((rg, i) => {
            const yy = -fs * (1.0 + i * 1.3);
            let px = 0;               // průsečík vodorovné přímky y = yy s obvodem vlevo
            if (rg.type === 'circle') px = -Math.sqrt(Math.max(rg.r * rg.r - yy * yy, 0));
            else if (rg.type === 'rect') px = -rg.a / 2;
            else { const P = rg.pts; for (let k = 0; k < P.length; k++) { const A = P[k], B = P[(k + 1) % P.length]; if ((A[1] - yy) * (B[1] - yy) <= 0 && A[1] !== B[1]) { const xx = A[0] + (yy - A[1]) * (B[0] - A[0]) / (B[1] - A[1]); if (xx < px) px = xx; } } }
            const py = yy, lx = ob[0] - fs * 0.6, ly = yy + fs * 0.3;
            Ln(px, py, lx + fs * 0.2, py, 'lead');
            const txt = rg.type === 'circle' ? `Ø ${F(2 * rg.r)} m` : rg.type === 'rect' ? `${F(rg.a)} × ${F(rg.b)} m` : `D ekv ${F(r.earthing.steps.find((s) => s.key === 'D' + (i + 1)).value)} m`;
            T(lx, ly, txt, { a: 'end', k: 0.85 });
        });
        // výkopy – oranžové popisky vpravo nahoře
        const lx = Math.max(ob[2], 0) + fs * 1.2;
        const lyOf = (i) => ob[1] + fs * (0.6 + (rings.length - 1 - i) * 2.3) - labShift;
        const cross = (a, b, c, d) => { const o = (p, q, r2) => Math.sign((q[0] - p[0]) * (r2[1] - p[1]) - (q[1] - p[1]) * (r2[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
        let vykAng = -40;
        for (const angTry of [-40, -34, -46, -28, -52, -22]) {
            const segs = rings.map((rg, i) => { const a = angTry * Math.PI / 180, d = hit(rg, Math.cos(a), Math.sin(a)); return [[Math.cos(a) * d, Math.sin(a) * d], [lx - fs * 0.2, lyOf(i) + fs * 0.25]]; });
            if (!segs.some((s1, i) => segs.some((s2, j) => j > i && cross(s1[0], s1[1], s2[0], s2[1])))) { vykAng = angTry; break; }
        }
        rings.forEach((rg, i) => {
            const ang = vykAng * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang);
            const d = hit(rg, dx, dy), px = dx * d, py = dy * d;
            const ly = lyOf(i);
            Ln(px, py, lx - fs * 0.2, ly + fs * 0.25, 'vyk');
            T(lx, ly, `Výkop (${i + 1})`, { k: 0.9, cls: 'vykt bold' });
            T(lx, ly + fs * 1.0, `${prurez(Z[i])} (z${'₁₂₃'[i]} = ${F(Z[i])} m)`, { k: 0.78, cls: 'vykt' });
        });
        if (strips.length) {
            const ly = fs * 1.9, tx = Math.max(lx, stripStart + fs * 0.6);
            const target = Math.min(tx + fs * 1.2, stripStart + Lv - fs * 0.3);
            Ln(target, 0, tx - fs * 0.2, ly - fs * 0.35, 'vyk');
            T(tx, ly, `Výkop (P) – ${strips.length > 1 ? '2 × ' : ''}pásek L = ${F(g.Lp)} m`, { k: 0.9, cls: 'vykt bold' });
            T(tx, ly + fs * 1.0, `${prurez(Z[0])} (z = ${F(Z[0])} m)`, { k: 0.78, cls: 'vykt' });
        }
        // tyče
        let rods = [];
        if (sys === 'KKT') {
            if (g.custom && ME) rods = ME.rodPositions(ME.geometry(modelState())).map(([x, y]) => [x, -y]);
            else if (pole) rods = Array.from({ length: g.nRods }, (_, k) => { const a = 2 * Math.PI * k / g.nRods + (g.nRods === 4 ? Math.PI / 4 : 0); return [Math.cos(a) * g.D2 / 2, Math.sin(a) * g.D2 / 2]; });
            else rods = rectRods(g.a2, g.b2, g.nRods);
        }
        rods.forEach(([x, y]) => E.push(`<circle class="rod" cx="${x.toFixed(3)}" cy="${y.toFixed(3)}" r="${(fs * 0.32).toFixed(3)}"/>`));
        // legenda vlevo nahoře
        const lgx = vb[0] + fs * 0.6, lgy = vb[1] + fs * 1.1;
        Ln(lgx, lgy - fs * 0.3, lgx + fs * 1.6, lgy - fs * 0.3, 'ze');
        T(lgx + fs * 2, lgy, 'zemnící pás FeZn 30×4 – čárkovaný', { k: 0.72 });
        let lrow = 1;
        if (rods.length) { E.push(`<circle class="rod" cx="${(lgx + fs * 0.8).toFixed(3)}" cy="${(lgy + fs * 0.8).toFixed(3)}" r="${(fs * 0.32).toFixed(3)}"/>`); T(lgx + fs * 2, lgy + fs * 1.1, `tyč SR02 L 1,5 m (${rods.length} ks)`, { k: 0.72 }); lrow++; }
        {
            const yy = lgy + fs * 1.1 * lrow, q = fs * 0.32, cx = lgx + fs * 0.8, cy = yy - fs * 0.3;
            E.push(`<rect class="dts" x="${(cx - q).toFixed(3)}" y="${(cy - q).toFixed(3)}" width="${(2 * q).toFixed(3)}" height="${(2 * q).toFixed(3)}"/>`);
            if (input.building.includes('stozar')) { Ln(cx - q, cy - q, cx + q, cy + q, 'dtsx'); Ln(cx + q, cy - q, cx - q, cy + q, 'dtsx'); }
            const who = input.building.startsWith('us_') ? 'ÚS' : 'DTS';
            T(lgx + fs * 2, yy, !pole ? `DTS – půdorys ${F(a0)} × ${F(b0)} m`
                : pl ? `${who} – sloup ${esc(pl.typ)}: pata d₂ = ${mmToCz(pl.d2)} m, h = ${F(pl.h, 1)} m`
                    : `${who} – pata ${F(g.Dbase)} × ${F(g.Dbase)} m`, { k: 0.72 });
        }
        // D₁ · D₂ dole + měřítko
        const Ds = r.earthing.steps.filter((s) => /^D\d$/.test(s.key)).map((s) => s.value);
        const Dvals = Ds.length ? Ds : [g.D1, g.D2].concat(sys === 'KKK' ? [g.D3] : []);
        T(vb[0] + vb[2] / 2, vb[1] + vb[3] - fs * 0.5, Dvals.map((v, i) => `D${'₁₂₃'[i]} = ${F(v)} m`).join(' · ') + (g.custom || !pole ? ' (náhradní průměr dle 3-7)' : ''), { a: 'middle', k: 0.85 });
        const nice = [1, 2, 5, 10].find((v) => v >= span / 7) || 10;
        const sx = vb[0] + fs * 0.6, sy = vb[1] + vb[3] - fs * 2.2;
        Ln(sx, sy, sx + nice, sy, 'scale'); Ln(sx, sy - fs * 0.25, sx, sy + fs * 0.25, 'scale'); Ln(sx + nice, sy - fs * 0.25, sx + nice, sy + fs * 0.25, 'scale');
        T(sx + nice + fs * 0.3, sy + fs * 0.3, `${nice} m`, { k: 0.75 });
        return `<svg viewBox="${vb.map((v) => v.toFixed(3)).join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Schéma uzemnění v měřítku">
            <style>
                .ze{fill:none;stroke:#111;stroke-width:${(sw * 2.2).toFixed(4)};stroke-dasharray:${(fs * 0.55).toFixed(3)} ${(fs * 0.35).toFixed(3)}}
                .strip{stroke-dasharray:${(fs * 0.55).toFixed(3)} ${(fs * 0.35).toFixed(3)}}
                ${pole ? `.conn{stroke:#111;stroke-width:${(sw * 2.2).toFixed(4)};stroke-dasharray:${(fs * 0.55).toFixed(3)} ${(fs * 0.35).toFixed(3)}}
                .axis{stroke:#c8c8c8;stroke-width:${(sw * 0.6).toFixed(4)};stroke-dasharray:${(fs * 1.2).toFixed(3)} ${(fs * 0.25).toFixed(3)} ${(fs * 0.15).toFixed(3)} ${(fs * 0.25).toFixed(3)}}`
                : `.conn{stroke:#555;stroke-width:${(sw * 1.2).toFixed(4)}}
                .axis{stroke:#bbb;stroke-width:${sw.toFixed(4)};stroke-dasharray:${(fs * 0.5).toFixed(3)} ${(fs * 0.3).toFixed(3)}}`}
                .dts{fill:#f4f4f4;stroke:#111;stroke-width:${(sw * 2).toFixed(4)}}
                .dtsc{fill:none;stroke:#111;stroke-width:${(sw * 1.5).toFixed(4)}}
                .dtsx{stroke:#555;stroke-width:${sw.toFixed(4)}}
                .dim,.ext{stroke:#333;stroke-width:${(sw * 0.9).toFixed(4)}}
                .ext{stroke:#999;stroke-dasharray:${(fs * 0.2).toFixed(3)} ${(fs * 0.2).toFixed(3)}}
                .lead{stroke:#888;stroke-width:${(sw * 0.9).toFixed(4)}}
                .vyk{stroke:#e0641b;stroke-width:${(sw * 1.3).toFixed(4)}}
                .brk{stroke:#111;stroke-width:${(sw * 1.4).toFixed(4)}}
                .rod{fill:#c62828}
                .scale{stroke:#111;stroke-width:${(sw * 1.3).toFixed(4)}}
                text{font-family:Inter,sans-serif;fill:#222}
                .halo{paint-order:stroke;stroke:#fff;stroke-width:${(fs * 0.28).toFixed(3)};stroke-linejoin:round} .bold{font-weight:700} .vykt{fill:#e0641b} .dimt{fill:#111} .muted{fill:#777}
            </style>${E.join('')}</svg>`;
    }

    /** Tyče na obdélníku: nejdřív rohy, zbytek rozdělit na strany podle délky (jako obr. 7.3 normy). */
    function rectRods(a, b, n) {
        const pts = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
        if (n <= 4) return pts.slice(0, n);
        const sides = [[pts[0], pts[1], a], [pts[1], pts[2], b], [pts[2], pts[3], a], [pts[3], pts[0], b]];
        const m = n - 4, per = 2 * (a + b);
        const raw = sides.map((s) => m * s[2] / per);
        const cnt = raw.map(Math.floor);
        let left = m - cnt.reduce((x, y) => x + y, 0);
        raw.map((v, i) => [v - cnt[i], i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
        const out = pts.slice();
        sides.forEach(([p, q], i) => { for (let k = 1; k <= cnt[i]; k++) { const t = k / (cnt[i] + 1); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
        return out;
    }

    // ─── PROTOKOL: stránky A4 na šířku, bloky se nikdy nerozdělí ───
    function protocolBlocks() {
        const { r, input } = lastResult;
        const res = r.resistivity, e = r.earthing;
        const b = C.BUILDINGS[input.building];
        const ok = r.assessment.ok;
        const tmp = document.createElement('div');
        tmp.innerHTML = stepsHTML(e, b.shape, input.system);
        const steps = Array.from(tmp.children).map((el) => el.outerHTML);
        steps[0] = `<div class="proto-h">2. Výpočet zemního odporu <small>(PNE 33 0000-4 ed.6, kap. 3.3–3.4)</small></div>` + steps[0];
        const left = [`<div class="calc-intro">${rhoHTML(res)}</div>`].concat(steps, [
            `<div class="final-result-box ${ok ? 'ok' : 'fail'}">${ok ? '✅' : '❌'} R = ${F(e.R)} Ω — uzemnění ${ok ? 'VYHOVUJE' : 'NEVYHOVUJE'}</div>`,
            `<div class="proto-h">3. Posouzení</div>${assessHTML(r.assessment)}`
        ]);
        const schema = `<div class="card-p schema-card"><div class="card-title">Schéma uzemnění – ${esc(b.label)} · ${esc(selectedImage.label)}</div>${schemaSVG(r, input)}</div>`;
        const cards = trenchCards(r.trenches);
        // Upozornění se zobrazují jen při modelování (krok Model), do protokolu / PDF se nedávají.
        const meta = [
            `Typ: <b>${esc(b.label)}</b>`, `Zemnič: <b>${esc(selectedImage.label)}</b>`, `Datum měření: <b>${fmtDate(input.date)}</b>`,
            ...(chosenPole() ? [`Sloup: <b>${esc(chosenPole().typ)}</b> (${esc(chosenPole().maker)}, KL A0201.201A) – d₂ = ${mmToCz(chosenPole().d2)} m, h = ${F(chosenPole().h, 1)} m`] : []),
            `Podmínky: <b>${input.condition === 'dest' ? 'déšť / mokro' : 'sucho'}</b> (K = ${F(res.K)}, ${MONTHS_CZ[r.month - 1]})`,
            `ρ<sub>vyp</sub> = <b>${F(C.r1(res.rhoVyp), 1)} Ω·m</b>`,
            ...(r.assessment.env ? [`Prostředí: <b>${esc(envText(r.assessment.env))}</b> (U<sub>vTp</sub> = ${F(r.assessment.env.UvTp, r.assessment.env.UvTp % 1 ? 1 : 0)} V)`] : [])
        ].map((x) => `<span>${x}</span>`).join('');
        const logo = '<img class="a4-logo" src="images/sb-projekt-logo.png" alt="SB projekt" onerror="this.remove()">';
        const head1 = `<div class="a4-title-block"><div class="a4-title">Výpočet uzemnění dle PNE 33 0000 – 4 – 6. vydání</div>
            <div class="a4-meta">${meta}</div><div class="a4-norms">Použité normy: ${esc(CFG.NORMS.join(' · '))}</div></div>${logo}`;
        const headN = `<div class="a4-title-block"><div class="a4-title small">Výpočet uzemnění – ${esc(b.label)} · ${esc(selectedImage.label)}</div></div>${logo}`;
        const foot = `SB projekt · Kalkulačka uzemnění ${esc(VERZE)} · ${esc(b.label)} · měření ${fmtDate(input.date)}`;
        return { left, schema, cards, head1, headN, foot };
    }

    function pageShell(head, foot, small) {
        return `<section class="a4${small ? ' cont' : ''}"><header class="a4-head">${head}</header>
            <div class="a4-body"><div class="a4-left"></div><div class="a4-right"></div></div>
            <footer class="a4-foot"><span>${foot}</span><span class="a4-pg"></span></footer></section>`;
    }

    /**
     * Rozložení protokolu jako sloupce v novinách:
     *  - strana 1: schéma vpravo nahoře, výpočty tečou levým sloupcem a pak vpravo pod schématem,
     *  - další strany: výpočty vlevo, pak vpravo,
     *  - po výpočtech karty (délka výkopů, obnova vegetace, upozornění) – pokud se vejdou pod výpočty,
     *    zůstanou na stejné stránce, jinak pokračují na další.
     * Žádný blok se nedělí; výšky se měří na neviditelné zkušební stránce.
     */
    async function paginate(P, slack = 0) {
        const stage = $('proto-stage');
        stage.innerHTML = pageShell(P.head1, P.foot, false) + pageShell(P.headN, P.foot, true);
        const [p1, pn] = stage.querySelectorAll('.a4');
        const col = p1.querySelector('.a4-left');
        const mk = (html) => { const w = document.createElement('div'); w.className = 'blk'; w.innerHTML = html; return w; };
        const flow = P.left.concat(P.cards);
        const els = flow.map((h) => { const e = mk(h); col.appendChild(e); return e; });
        const schemaEl = mk(P.schema); p1.querySelector('.a4-right').appendChild(schemaEl);
        if (window.PixelCovers) window.PixelCovers.paintIcons(stage);
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const H = (el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).marginBottom || 0)];
        const hs = els.map(H), hSchema = H(schemaEl);
        const cap1 = col.clientHeight - 2 - slack, capN = pn.querySelector('.a4-left').clientHeight - 2 - slack;
        const newPage = (first) => ({ cols: [{ used: 0, list: [] }, { used: first ? hSchema[0] + hSchema[1] : 0, list: [] }], cap: first ? cap1 : capN });
        const pages = [newPage(true)];
        let pi = 0, ci = 0;
        flow.forEach((html, i) => {
            const [h, gap] = hs[i];
            for (;;) {
                const pg = pages[pi], c = pg.cols[ci];
                const emptyPage = !pg.cols[0].list.length && !pg.cols[1].list.length && pi > 0;
                if (c.used + h <= pg.cap || (emptyPage && ci === 0)) { c.list.push(html); c.used += h + gap; break; }
                if (ci === 0) ci = 1; else { pages.push(newPage(false)); pi++; ci = 0; }
            }
        });
        const out = $('proto-pages');
        out.innerHTML = '';
        pages.forEach((pg, i) => {
            const wrap = document.createElement('div');
            wrap.innerHTML = pageShell(i === 0 ? P.head1 : P.headN, P.foot, i > 0);
            const page = wrap.firstElementChild;
            const [L, R] = [page.querySelector('.a4-left'), page.querySelector('.a4-right')];
            if (i === 0) R.appendChild(mk(P.schema));
            pg.cols[0].list.forEach((h) => L.appendChild(mk(h)));
            pg.cols[1].list.forEach((h) => R.appendChild(mk(h)));
            page.querySelector('.a4-pg').textContent = `strana ${i + 1} / ${pages.length}`;
            out.appendChild(page);
        });
        if (window.PixelCovers) window.PixelCovers.paintIcons(out);
        stage.innerHTML = '';
        // pojistka: když něco ve skutečné stránce přeteče (zaokrouhlení, písma), rozložit znovu s rezervou
        const over = [...out.querySelectorAll('.a4-left, .a4-right')].some((c) => c.scrollHeight > c.clientHeight + 1);
        if (over && slack < 48) return paginate(P, slack + 12);
        fitPages();
    }
    /** Na obrazovce stránky zmenšit na šířku okna (při tisku plná velikost). */
    function fitPages() {
        const out = $('proto-pages');
        const a4 = out.querySelector('.a4');
        if (!a4) return;
        out.style.zoom = '';
        const w = a4.offsetWidth, avail = Math.max(280, out.parentElement.clientWidth - 8);
        out.style.zoom = String(Math.min(1, avail / w));
    }
    window.addEventListener('resize', () => { if (!$('protocol-wrapper').classList.contains('hidden')) fitPages(); });

    async function generateProtocol() {
        await paginate(protocolBlocks());
    }

    /** Chybová hláška přímo ve formuláři (alert() se v náhledu ani v některých WebView nezobrazí). */
    function formError(text, boxId) {
        const box = $(boxId || 'live-msgs');
        box.insertAdjacentHTML('afterbegin', `<div class="msg err">${esc(text)}</div>`);
    }

    // ─── OBRAZOVKY (titulka → otázky → model → protokol) ──────────
    const SCREENS = ['title', 'mereni', 'rho', 'stavba', 'zemnic', 'posouzeni', 'model'];
    const QUEST = ['mereni', 'rho', 'stavba', 'zemnic', 'posouzeni', 'model', 'protokol'];
    let current = 'title';
    let reached = -1; // nejvzdálenější krok, na který se uživatel už dostal (do něj se dá klikem vrátit)
    const isUS = () => !!C.BUILDINGS[tsTyp.value].us;
    const skipped = () => false; // dřív se u ÚS Posouzení přeskakovalo; teď se volí prostředí A / B / C
    function markQuest(name) {
        const at = QUEST.indexOf(name);
        if (at > reached) reached = at;
        document.querySelectorAll('#quest li').forEach((li) => {
            const i = QUEST.indexOf(li.dataset.q);
            const skip = skipped(li.dataset.q);
            const canGo = !skip && i !== at; // klikat jde na všechny kroky – dopředu se kontrolují vyplněné údaje
            li.classList.toggle('active', i === at);
            li.classList.toggle('done', i < at);
            li.classList.toggle('skipped', skip);
            li.classList.toggle('clickable', canGo);
            li.tabIndex = canGo ? 0 : -1;
            li.setAttribute('role', 'button');
            li.setAttribute('aria-disabled', canGo ? 'false' : 'true');
            li.title = canGo ? 'Přejít na krok' : '';
            if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        });
    }
    /** Klik na záložku: zpět kamkoli, dopředu taky – ale jen přes vyplněné údaje (jinak zastaví na prvním nevyplněném kroku). */
    async function goToQuest(target) {
        const ti = QUEST.indexOf(target);
        if (ti < 0 || skipped(target)) return;
        const onProtocol = !$('protocol-wrapper').classList.contains('hidden');
        const from = onProtocol ? QUEST.length - 1 : QUEST.indexOf(current);
        if (ti === from) return;
        // dopředu: zkontrolovat všechny kroky mezi tím
        if (ti > from) {
            for (let i = Math.max(from, 0); i < ti; i++) {
                const q = QUEST[i];
                const err = CHECKS[q] && CHECKS[q]();
                if (err) { leaveProtocol(); show(q); formError(err, 'msgs-' + q); return; }
            }
        }
        if (target === 'protokol') { $('calc-btn').click(); return; }
        leaveProtocol();
        if (target === 'model') enterModel(); else show(target);
    }
    function leaveProtocol() {
        if ($('protocol-wrapper').classList.contains('hidden')) return;
        $('protocol-wrapper').classList.add('hidden');
        $('input-wrapper').classList.remove('hidden');
        placeQuestBar(false);
    }
    /** Lišta se záložkami je vidět i nad protokolem (při tisku skrytá). */
    function placeQuestBar(onProtocol) {
        const top = $('game-top');
        if (onProtocol) $('proto-head').appendChild(top);
        else $('input-wrapper').prepend(top);
    }
    document.querySelectorAll('#quest li').forEach((li) => {
        li.addEventListener('click', () => goToQuest(li.dataset.q));
        li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToQuest(li.dataset.q); } });
    });
    function show(name) {
        current = name;
        SCREENS.forEach((n) => $('scr-' + n).classList.toggle('hidden', n !== name));
        $('game-top').classList.toggle('hidden', name === 'title');
        markQuest(name);
        const msgs = $('msgs-' + name); if (msgs) msgs.innerHTML = '';
        window.scrollTo({ top: 0 });
        const scr = $('scr-' + name);
        const focusEl = scr.querySelector('input:not([type=radio]):not([disabled]), .picker-card.selected, .picker-card, [data-next]');
        if (focusEl && name !== 'title') setTimeout(() => focusEl.focus({ preventScroll: true }), 30);
        if (name === 'model' && editor) setTimeout(() => editor.refit(), 0);
        if (name === 'posouzeni') refreshPosouzeni();
    }
    // ─── POSOUZENÍ: DTS (75 / 150 V) nebo ÚS (prostředí A / B / C) ───
    // zemní proud: DTS vždy 30 A; ÚS 30 A, pokud projektant nezaškrtne jinou hodnotu
    function currentIE() { return isUS() && $('ie-custom').checked ? num($('ie-us').value) : CFG.IE_MIN; }
    const envText = (env) => env ? `${env.env} – ${CFG.US_ENV[env.env].label.toLowerCase()}` : '';
    function usRemoteUvtp() {
        const rhoS = num($('rho-s').value) > 0 ? num($('rho-s').value) : num($('rho-measured').value);
        try { return C.uvtpRemote(rhoS); } catch (e) { return null; }
    }
    function refreshPosouzeni() {
        const us = isUS();
        $('pos-dts').classList.toggle('hidden', us);
        $('pos-us').classList.toggle('hidden', !us);
        $('h-posouzeni').textContent = us ? 'V jakém prostředí stojí úsekový spínač?' : 'Jaké dotykové napětí platí?';
        if (!us) return;
        const sys = selectedImage ? C.SYSTEMS[selectedImage.system] : C.SYSTEMS.KK;
        const custom = $('ie-custom').checked;
        $('ie-box').classList.toggle('hidden', !custom);
        const k = CFG.K_US[sys.kUS], nR = sys.kUS === 'threeRings' ? 3 : 2;
        const IE = currentIE() >= CFG.IE_MIN ? currentIE() : CFG.IE_MIN;
        $('ie-us-show').textContent = F(IE, IE % 1 ? 1 : 0);
        const rem = usRemoteUvtp();
        $('env-c-uvtp').textContent = rem ? `${F(rem.UvTp, 1)} V` : 'vypočte se';
        ['A', 'B', 'C'].forEach((e) => {
            const U = e === 'C' ? (rem && rem.UvTp) : CFG.US_ENV[e].UvTp;
            document.querySelector(`[data-env-limit="${e}"]`).textContent = U ? `limit ${F(C.r2(k * U / IE))} Ω (${nR} kruhy)` : `${nR} kruhy`;
        });
        const isC = radioVal('us-env') === 'C';
        $('remote-box').classList.toggle('hidden', !isC);
        if (!$('remote-def').children.length) {
            $('remote-def').innerHTML = CFG.US_REMOTE_DEF.map((t, i) => `<tr><td>${'abcdef'[i]})</td><td>${esc(t)}</td></tr>`).join('');
        }
        const R = CFG.US_REMOTE;
        $('remote-calc').innerHTML = rem
            ? `U<sub>vTp</sub> = U<sub>Tp</sub> · (1 + (R<sub>F1</sub> + 1,5 · ρ<sub>S</sub>) / Z<sub>T</sub>) = ${R.UTp} · (1 + (${R.RF1} + 1,5 · ${F(rem.rhoS, 1)}) / ${R.ZT}) = <b>${F(rem.UvTp, 1)} V</b><br>U<sub>Tp</sub> = ${R.UTp} V, R<sub>F1</sub> = ${R.RF1} Ω (boty), Z<sub>T</sub> = ${R.ZT} Ω (lidské tělo) – PNE 33 3301-1 ed.2 vzorec (1), PNE 33 0000-1 ed.7 příloha č. 10.`
            : 'Zadej rezistivitu – z ní se vypočte U<sub>vTp</sub>.';
    }
    document.getElementsByName('us-env').forEach((r) => r.addEventListener('change', () => { refreshPosouzeni(); save(); }));
    ['rho-s', 'ie-us'].forEach((id) => $(id).addEventListener('input', () => { refreshPosouzeni(); save(); }));
    $('ie-custom').addEventListener('change', () => { refreshPosouzeni(); save(); if ($('ie-custom').checked) $('ie-us').focus(); });
    // kontrola před „Další“
    const CHECKS = {
        rho: () => (num($('rho-measured').value) > 0 ? null : 'Zadej naměřenou rezistivitu půdy (kladné číslo v Ω·m).'),
        zemnic: () => (selectedImage ? null : 'Vyber typ zemniče – klikni na obrázek.'),
        posouzeni: () => (currentIE() >= CFG.IE_MIN ? null : `Zemní proud I_RES musí být alespoň ${CFG.IE_MIN} A (ČEZd TST 0017 kap. 3.2.6.2) – při vyšším skutečném proudu zadej ten vyšší.`)
    };
    function next() {
        const err = CHECKS[current] && CHECKS[current]();
        if (err) { const box = $('msgs-' + current); box.innerHTML = ''; formError(err, 'msgs-' + current); return; }
        if (current === 'posouzeni') { enterModel(); return; }
        show(SCREENS[SCREENS.indexOf(current) + 1]);
    }
    function back() {
        let i = Math.max(1, SCREENS.indexOf(current) - 1);
        if (skipped(SCREENS[i])) i--;
        show(SCREENS[i]);
    }
    document.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', next));
    document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => (current === 'mereni' ? show('title') : back())));
    $('start-btn').addEventListener('click', () => show('mereni'));
    // Enter = Další (mimo model a tlačítka)
    $('input-wrapper').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || current === 'title' || current === 'model') return;
        if (e.target.tagName === 'BUTTON' || e.target.closest('#quest')) return;
        e.preventDefault(); next();
    });
    // volba U_vTp dlaždicemi → skrytý select
    document.getElementsByName('uvtp-choice').forEach((r) => r.addEventListener('change', () => {
        $('u-vtp').value = r.value; $('u-vtp').dispatchEvent(new Event('change'));
    }));
    function syncUvtp() { document.getElementsByName('uvtp-choice').forEach((r) => { r.checked = r.value === $('u-vtp').value; }); }

    function enterModel() {
        const d = state.dims;
        if (!(num(d.Dbase) > 0)) d.Dbase = '0.5';
        if (!(num(d.a0) > 0)) d.a0 = '3.5';
        if (!(num(d.b0) > 0)) d.b0 = '3';
        if (!(num(d.Lp) > 0)) d.Lp = '12.5';
        renderDims();
        $('model-title').textContent = `Model zemniče — ${C.BUILDINGS[tsTyp.value].label} · ${selectedImage.label}`;
        updateModelTools();
        show('model');
        update();
    }
    $('prev-btn').addEventListener('click', () => show('posouzeni'));

    // ─── ODEMČENÍ TVARU (atypický zemnič) ─────────────────────────
    function updateModelTools() {
        const on = !!state.dims.custom;
        $('unlock-btn').textContent = on ? '🔒 Vrátit tvar podle normy' : '🔓 Odemknout tvar zemniče';
        $('unlock-btn').classList.toggle('active', on);
        $('del-pt-btn').classList.toggle('hidden', !on);
        $('unlock-hint').textContent = on
            ? 'Tahej bílé body; za malé „+“ uprostřed hrany přidáš bod; bod smažeš dvojklikem nebo klávesou Delete. Výpočet použije náhradní průměr z plochy (čl. 3.3.1).'
            : 'Atyp (např. výsek kvůli sousední stavbě): odemkni a tahej body obvodů.';
    }
    $('unlock-btn').addEventListener('click', () => {
        if (!window.ModelEditor) return;
        state.dims.custom = state.dims.custom ? null : { rings: window.ModelEditor.toPolygons(modelState()) };
        updateModelTools();
        update();
        if (editor) editor.refit();
    });
    $('del-pt-btn').addEventListener('click', () => {
        if (!editor || !editor.deleteSelected()) formError('Vyberte bod obvodu (klikněte na bílý čtvereček). Obvod musí mít alespoň 3 body.');
    });

    // ─── INTERAKTIVNÍ MODEL (model-editor.js) ─────────────────────
    function modelState() {
        const d = state.dims, b = C.BUILDINGS[tsTyp.value];
        const rt = lastResult && (lastResult.r.assessment.checks.find((c) => c.key === 'rtmax') || lastResult.r.assessment.checks.find((c) => c.key === 'us'));
        return {
            shape: b.shape, tower: !!b.tower, system: selectedImage ? selectedImage.system : 'KK',
            Dbase: fixedBase() ? CFG.POLE_BASE_D : (num(d.Dbase) > 0 ? num(d.Dbase) : 0.5),
            lockBase: fixedBase(), pole: chosenPole(), a0: num(d.a0) > 0 ? num(d.a0) : 3.5, b0: num(d.b0) > 0 ? num(d.b0) : 3,
            Lp: num(d.Lp) > 0 ? num(d.Lp) : 12.5, nStrips: parseInt(d.nStrips, 10) || 1, nRods: parseInt(d.nRods, 10) || 8,
            custom: d.custom || null,
            result: lastResult ? { R: lastResult.r.earthing.R, ok: lastResult.r.assessment.ok, max: rt ? rt.max : NaN } : null
        };
    }
    const editor = window.ModelEditor ? window.ModelEditor.create($('model-canvas'), {
        get: modelState,
        set(patch) {
            Object.entries(patch).forEach(([k, v]) => {
                state.dims[k] = typeof v === 'number' ? String(+v.toFixed(2)) : v;
                const el = $('dim-' + k);
                if (el && typeof v === 'number') el.value = state.dims[k];
            });
            update();
        },
        pick(f) { const el = $('dim-' + f); if (el) { el.focus(); if (el.select) el.select(); } }
    }) : null;

    // ─── HLAVNÍ AKCE ───────────────────────────────────────────────
    $('calc-btn').addEventListener('click', async () => {
        update();
        if (!selectedImage) { formError('Vyberte typ uzemnění – klikněte na schéma zemniče.'); picker.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
        if (!lastResult) {
            const err = document.querySelector('#live-msgs .msg.err');
            if (!err) formError('Vyplňte rezistivitu a všechny rozměry zemniče.');
            $('live-msgs').scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
        if (fixedBase() && !chosenPole()) {
            formError('Vyber sloup (DTS jednosloupová) – v části Přesné hodnoty pod modelem.');
            const ps = $('dim-pole'); if (ps) { ps.scrollIntoView({ behavior: 'smooth', block: 'center' }); ps.focus(); }
            return;
        }
        if (!window.katex) { formError('Nepodařilo se načíst KaTeX (vendor/katex) – vzorce nelze vykreslit.'); return; }
        $('input-wrapper').classList.add('hidden');
        $('protocol-wrapper').classList.remove('hidden');
        placeQuestBar(true);
        markQuest('protokol');
        await generateProtocol();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('back-btn').addEventListener('click', () => {
        leaveProtocol();
        show('model');
    });

    // ─── PLATFORMA (web / Electron / Android) ──────────────────────
    // Electron: preload.js vystaví window.uzemneniApp.savePdf(name) – dialog „Uložit“ + PDF A4.
    // Android (Capacitor): nativní plugin „Tisk“ → systémový tisk Androidu (vč. Uložit jako PDF).
    const cap = window.Capacitor;
    const isAndroidApp = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
    const isDesktopApp = !!window.uzemneniApp;
    // Webová verze (GitHub Pages): odkazy na Projekt Manager (claude.ai) a Vnější vlivy (GitHub Pages)
    if (/github\.io$/.test(location.hostname)) {
        const PM_URL = 'https://claude.ai/artifact/WZkuAWj8gAiESQxnLoTKdz';
        const VV_URL = 'https://kubalda.github.io/Projektov-pl-nova-/vnejsi-vlivy/';
        document.querySelectorAll('.pm-link').forEach((a) => {
            a.href = PM_URL; a.target = '_blank'; a.rel = 'noopener';
            const v = a.cloneNode(false);
            v.href = VV_URL; v.textContent = '⚡ Vnější vlivy';
            if (a.classList.contains('title-pm')) { a.after(v); return; }
            const g = document.createElement('span');
            g.style.cssText = 'display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center';
            a.replaceWith(g); g.append(a, v);
        });
    }
    if (isAndroidApp || isDesktopApp) {
        document.documentElement.classList.add('is-app');
        document.querySelectorAll('.pm-link').forEach((a) => a.remove());
    }
    function pdfName() {
        const b = C.BUILDINGS[tsTyp.value];
        const d = (measureDate.value || '').replace(/-/g, '');
        return `Uzemneni_${(b ? b.label : 'vypocet').replace(/[^A-Za-z0-9ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž]+/g, '_')}_${d}.pdf`;
    }
    if (window.KALK_NAHLED) {
        const pb = $('print-btn');
        pb.disabled = true;
        pb.textContent = '🖨️ Tisk / PDF – jen v aplikaci';
        pb.title = 'V náhledu nelze tisknout; v aplikaci pro Windows a Android tlačítko funguje.';
    }
    $('print-btn').addEventListener('click', async () => {
        try {
            if (isDesktopApp) { await window.uzemneniApp.savePdf(pdfName()); return; }
            if (isAndroidApp && cap.Plugins && cap.Plugins.Tisk) { await cap.Plugins.Tisk.print({ name: pdfName().replace(/\.pdf$/, '') }); return; }
        } catch (e) { banner('Tisk se nepodařil: ' + (e && e.message ? e.message : e), [['OK', null, true]]); return; }
        window.print();
    });

    // ─── VERZE A AKTUALIZACE ───────────────────────────────────────
    // Stahování a ověření (SHA-256) dělá nativní část aplikace z pevné adresy na GitHubu;
    // stránka jen zobrazí oznámení. ready() = „nová verze naběhla“ – jinak se aplikace sama
    // vrátí k předchozí (vestavěné) verzi.
    const VERZE = window.KALK_VERZE || '–';
    (() => {
        const p = document.createElement('p');
        p.className = 'app-version';
        p.textContent = `Verze ${VERZE}`;
        $('input-wrapper').appendChild(p);
    })();
    function banner(text, actions) {
        const old = document.querySelector('.update-banner'); if (old) old.remove();
        const el = document.createElement('div');
        el.className = 'update-banner no-print';
        el.setAttribute('role', 'status');
        el.innerHTML = `<span>${esc(text)}</span>`;
        actions.forEach(([label, fn, primary]) => {
            const btn = document.createElement('button');
            btn.type = 'button'; btn.textContent = label; btn.className = primary ? 'primary-btn' : 'sec-btn';
            btn.addEventListener('click', () => { el.remove(); if (fn) fn(); });
            el.appendChild(btn);
        });
        document.body.appendChild(el);
    }
    function onUpdateInfo(info, apply) {
        if (!info) return;
        if (info.status === 'ready') {
            banner(`Je k dispozici nová verze kalkulačky ${info.version}.`, [['Načíst teď', apply, true], ['Později', null]]);
        } else if (info.status === 'needs-install') {
            banner(`Verze ${info.version} vyžaduje novou instalaci aplikace – vyžádejte si nový instalační soubor.`, [['OK', null, true]]);
        } else if (info.status === 'reverted') {
            banner(`Verze ${info.version} se nepodařilo spustit – aplikace se vrátila k verzi ${VERZE}.`, [['OK', null, true]]);
        }
    }
    if (isDesktopApp && window.uzemneniApp.onUpdate) {
        window.uzemneniApp.onUpdate((info) => onUpdateInfo(info, () => window.uzemneniApp.applyUpdate()));
    }
    const nativeUpd = isAndroidApp && cap.Plugins && cap.Plugins.Aktualizace;
    async function androidUpdates() {
        try {
            const last = await nativeUpd.lastResult();
            if (last && last.status === 'reverted') onUpdateInfo(last);
            const info = await nativeUpd.check({ current: VERZE });
            onUpdateInfo(info, () => nativeUpd.apply({ version: info.version }));
        } catch (e) { /* offline nebo GitHub nedostupný – nevadí, běží stávající verze */ }
    }

    // ─── START ─────────────────────────────────────────────────────
    measureDate.value = new Date().toISOString().split('T')[0];
    restore();
    if (window.PixelCovers && window.PixelCovers.paintIcons) window.PixelCovers.paintIcons();
    buildTsPicker();
    buildPicker();
    update();

    // Stránka úspěšně naběhla → potvrdit nativní části (pojistka aktualizací)
    try {
        if (isDesktopApp && window.uzemneniApp.ready) window.uzemneniApp.ready(VERZE);
        if (nativeUpd) { nativeUpd.ready({ version: VERZE }); androidUpdates(); }
    } catch (e) { /* ignorovat */ }
});
