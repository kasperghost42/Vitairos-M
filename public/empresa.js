const el = id => document.getElementById(id);
const labels = ['Muy triste', 'Triste', 'Neutral', 'Contento', 'Feliz', 'Muy feliz'];
const colors = ['#193d52', '#43728e', '#b6d2df', '#8bcfc5', '#26a69a', '#076459'];
const phrases = ['Esta semana me costó encontrar energía.', 'Me vendría bien una pausa.', 'La semana fue bastante habitual.', 'Pude avanzar a mi ritmo.', 'Me alegró colaborar con el equipo.', 'Terminé la semana con mucho entusiasmo.'];
let groups = [];

function addGroup(name = '', size = 20) {
  const row = document.createElement('div');
  row.className = 'group-row';
  row.innerHTML = '<label>Departamento<input required maxlength="40"></label><label>Personas<input required type="number" min="1" max="1000"></label><button type="button" class="button secondary">Quitar</button>';
  row.querySelector('input').value = name;
  row.querySelector('[type=number]').value = size;
  row.querySelector('button').onclick = () => {
    if (el('groups').children.length > 1) row.remove();
    else el('notice').textContent = 'Conserva al menos un grupo.';
  };
  el('groups').append(row);
  return row;
}

function simulate(name, size, spread) {
  let center = 30 + Math.random() * 40;
  const weeks = Array.from({length:8}, () => {
    center = Math.max(15, Math.min(85, center + (Math.random() - .5) * 20));
    const counts = Array(6).fill(0);
    let sum = 0;
    for (let i = 0; i < size; i++) {
      const score = Math.round(Math.max(0, Math.min(100, center + (Math.random() < .5 ? -1 : 1) * Math.random() * spread)));
      counts[Math.min(5, Math.floor((score + 10) / 20))]++;
      sum += score;
    }
    return {counts, sum};
  });
  return {name, size, weeks};
}

function generate() {
  const names = new Set();
  const next = [];
  for (const row of el('groups').children) {
    const [name, size] = row.querySelectorAll('input');
    const value = name.value.trim();
    if (!value || names.has(value.toLocaleLowerCase())) {
      name.setCustomValidity('Usa un nombre de grupo distinto y con texto.');
      name.reportValidity();
      name.setCustomValidity('');
      return;
    }
    names.add(value.toLocaleLowerCase());
    next.push(simulate(value, Number(size.value), Number(el('mix').value)));
  }
  groups = next;
  el('company-group-count').textContent = groups.length.toLocaleString('es-CL');
  el('company-population').textContent = groups.reduce((sum, group) => sum + group.size, 0).toLocaleString('es-CL');
  el('filter').replaceChildren(new Option('Todos los grupos','all'), ...groups.map((g,i)=>new Option(g.name,i)));
  render();
  el('notice').textContent = 'Simulación generada.';
}

function render() {
  const selected = el('filter').value === 'all' ? groups : [groups[Number(el('filter').value)]];
  const emotion = Number(el('emotion').value);
  const population = selected.reduce((sum,g)=>sum+g.size,0);
  el('metric').textContent = emotion < 0 ? 'Ánimo promedio en la escala de Persona (0 a 100).' : 'Porcentaje y cantidad de personas con la emoción seleccionada.';
  el('bars').replaceChildren();
  for (let w=0; w<8; w++) {
    const total = selected.reduce((n,g)=>n+(emotion < 0 ? g.weeks[w].sum : g.weeks[w].counts[emotion]),0);
    const value = Math.round(total / population * (emotion < 0 ? 1 : 100));
    const row = document.createElement('div');
    row.className = 'trend-row';
    row.innerHTML = '<span>Sem. '+(w+1)+'</span><span class="track"><i class="fill" style="width:'+value+'%"></i></span><strong>'+(emotion < 0 ? value : value+'% · '+total)+'</strong>';
    el('bars').append(row);
  }
  let start = 0;
  const slices = [];
  el('legend').replaceChildren();
  el('comments').replaceChildren();
  labels.forEach((label,i)=>{
    const n = selected.reduce((sum,g)=>sum+g.weeks[7].counts[i],0);
    const end = start + n/population*100;
    slices.push((emotion === -1 || emotion === i ? colors[i] : '#dce6e4')+' '+start+'% '+end+'%');
    start=end;
    const li = document.createElement('li');
    li.textContent = label+' · '+n+' de '+population;
    li.style.setProperty('--swatch',colors[i]);
    el('legend').append(li);
    if (n && (emotion < 0 || emotion === i)) {
      const comment = document.createElement('li');
      comment.textContent = label+' — «'+phrases[i]+'»';
      el('comments').append(comment);
    }
  });
  if (!el('comments').children.length) el('comments').textContent='Sin comentarios para esta selección.';
  el('pie').style.background='conic-gradient('+slices.join(',')+')';
  el('average').textContent='Ánimo promedio · '+Math.round(selected.reduce((s,g)=>s+g.weeks[7].sum,0)/population)+'/100';
  const rates=groups.map(g=>(g.weeks[7].counts[0]+g.weeks[7].counts[1])/g.size);
  const highest=Math.max(...rates);
  el('support').textContent=highest ? 'Mayor proporción de ánimo bajo en la última semana: '+groups.filter((g,i)=>rates[i]===highest).map(g=>g.name).join(', ')+' ('+Math.round(highest*100)+'%). Prioriza una conversación de equipo para conocer sus necesidades.' : 'Esta semana ningún grupo simulado registró ánimo bajo.';
}
addGroup('Operaciones',30);
addGroup('Administración',15);
el('add').onclick=()=>addGroup().querySelector('input').focus();
el('emotion').replaceChildren(new Option('Todas las emociones',-1), ...labels.map((label,i)=>new Option(label,i)));
el('piloto').onsubmit=e=>{e.preventDefault();generate();};
el('filter').onchange=el('emotion').onchange=render;
generate();
