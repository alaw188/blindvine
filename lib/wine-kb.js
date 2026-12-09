import { stripAccents } from './util.js';

// House reference list used when no AI provider is configured. Notes describe the
// style of the appellation, not a specific bottle, so guests are told to verify.
const ENTRIES = [
  {
    keys: ['champagne', 'brut', 'cuvee', 'cuvée', 'blanc de blancs', 'blanc de noirs', 'millésime', 'millesime'],
    category: 'Bubbles',
    varietals: 'Pinot Noir, Pinot Meunier, Chardonnay',
    region: 'Champagne, France',
    notes:
      'Pale gold with a fine, persistent mousse. Brioche, toasted almond and citrus zest on the nose, opening to crisp apple and lemon curd. Chalky, mineral finish with a long, savoury tail.',
  },
  {
    keys: ['prosecco', 'valdobbiadene', 'conegliano'],
    category: 'Bubbles',
    varietals: 'Glera',
    region: 'Prosecco DOC / Conegliano-Valdobbiadene, Veneto, Italy',
    notes:
      'Light straw with a frothy bead. White pear, peach and white blossom on the nose. Fresh, fruit-forward and off-dry on the palate with a clean, short finish.',
  },
  {
    keys: ['cava', 'penedes', 'penedès', 'corpinnat'],
    category: 'Bubbles',
    varietals: 'Macabeo, Xarel·lo, Parellada',
    region: 'Cava, Penedès, Catalonia, Spain',
    notes:
      'Pale lemon with steady bubbles. Green apple, citrus peel and a light toastiness from lees ageing. Dry, crisp and structured with a savoury, slightly earthy finish.',
  },
  {
    keys: ['franciacorta'],
    category: 'Bubbles',
    varietals: 'Chardonnay, Pinot Nero, Pinot Bianco',
    region: 'Franciacorta DOCG, Lombardy, Italy',
    notes:
      'Bright gold with a creamy mousse. Baked apple, hazelnut and bread crust, with a citrus lift. Full, rounded palate balanced by bright acidity.',
  },
  {
    keys: ['cremant', 'crémant', 'cremant de loire', 'cremant de bourgogne', 'cremant d alsace'],
    category: 'Bubbles',
    varietals: 'Chardonnay, Pinot Noir and local varieties',
    region: 'Crémant, France',
    notes:
      'Pale straw with fine bubbles. White blossom, green apple and a hint of buttered toast. Fresh and delicate with a light, creamy finish.',
  },
  {
    keys: ['lambrusco'],
    category: 'Bubbles',
    varietals: 'Lambrusco',
    region: 'Emilia-Romagna, Italy',
    notes:
      'Deep ruby with a lively pink foam. Red cherry, wild strawberry and a touch of violet. Dry, bright and lightly tannic with a refreshing bitter-almond finish.',
  },
  {
    keys: ['chablis', 'petit chablis'],
    category: 'White',
    varietals: 'Chardonnay',
    region: 'Chablis, Burgundy, France',
    notes:
      'Pale straw with a green tinge. White peach, green apple and lemon pith, framed by a distinctly flinty, oyster-shell minerality. Lean, stony and long.',
  },
  {
    keys: ['sancerre', 'pouilly fume', 'pouilly-fumé', 'pouilly fumé', 'menetou-salon', 'quincy', 'reuilly'],
    category: 'White',
    varietals: 'Sauvignon Blanc',
    region: 'Loire Valley, France',
    notes:
      'Bright lemon with green highlights. Gooseberry, lime leaf and white flowers, with a smoky, wet-stone edge. Crisp, linear and mineral.',
  },
  {
    keys: ['muscadet', 'muscadet sevre et maine', 'melon de bourgogne'],
    category: 'White',
    varietals: 'Melon de Bourgogne',
    region: 'Muscadet Sèvre et Maine, Loire, France',
    notes:
      'Very pale with a faint green cast. Citrus peel, green apple and a saline, sea-breeze note. Light, bone-dry and refreshing with a stony finish.',
  },
  {
    keys: ['vouvray', 'chenin', 'savennieres', 'savennières', 'coteaux du layon', 'quarts de chaume'],
    category: 'White',
    varietals: 'Chenin Blanc',
    region: 'Loire Valley, France',
    notes:
      'Golden straw. Baked apple, quince, honey and chamomile, with beeswax developing with age. Rounded yet lifted by bright acidity.',
  },
  {
    keys: ['marlborough', 'sauvignon blanc new zealand', 'nz sauvignon'],
    category: 'White',
    varietals: 'Sauvignon Blanc',
    region: 'Marlborough, New Zealand',
    notes:
      'Pale straw with green hues. Bursting with passionfruit, grapefruit and cut grass, plus a hint of jalapeño. Zesty, bright and intensely aromatic.',
  },
  {
    keys: ['mosel', 'riesling', 'spatlese', 'spätlese', 'kabinett', 'trocken', 'pfalz', 'rheinhessen', 'rheingau', 'nahe'],
    category: 'White',
    varietals: 'Riesling',
    region: 'Mosel / Rhine, Germany',
    notes:
      'Pale gold with green reflections. Lime, green apple and white peach over slate and crushed stone. Off-dry to dry, racy and light on its feet with a long, stony finish.',
  },
  {
    keys: ['alsace', 'gewurztraminer', 'pinot gris', 'tokay pinot gris'],
    category: 'White',
    varietals: 'Riesling, Pinot Gris, Gewürztraminer',
    region: 'Alsace, France',
    notes:
      'Deep straw. Ripe peach, apricot and spice, with a floral lift. Full and dry with a rich, oily texture and a long aromatic finish.',
  },
  {
    keys: ['pinot grigio', 'pinot gris italy', 'delle venezie', 'alto adige', 'friuli'],
    category: 'White',
    varietals: 'Pinot Grigio',
    region: 'Northern Italy',
    notes:
      'Pale straw, almost water-white. Crisp pear, green apple and a light almond note. Light, clean and dry with a brisk finish.',
  },
  {
    keys: ['soave', 'garganega'],
    category: 'White',
    varietals: 'Garganega',
    region: 'Soave DOC, Veneto, Italy',
    notes:
      'Light gold. White peach, citrus blossom and a hint of almond. Medium-bodied, dry and gently creamy with a savoury finish.',
  },
  {
    keys: ['vermentino', 'verdicchio', 'vernaccia'],
    category: 'White',
    varietals: 'Vermentino / Verdicchio',
    region: 'Sardinia, Tuscany and Marche, Italy',
    notes:
      'Bright straw. Citrus, green herb and a saline, sea-spray note. Crisp and linear with a slightly bitter, almond finish.',
  },
  {
    keys: ['albarino', 'albariño', 'rias baixas', 'rías baixas'],
    category: 'White',
    varietals: 'Albariño',
    region: 'Rías Baixas, Galicia, Spain',
    notes:
      'Pale lemon. White peach, apricot, citrus and a definite saline, coastal character. Dry, textured and fresh.',
  },
  {
    keys: ['verdejo', 'rueda'],
    category: 'White',
    varietals: 'Verdejo',
    region: 'Rueda, Castile and León, Spain',
    notes:
      'Pale green-yellow. Grapefruit, fennel and fresh herbs, with a light tropical note. Crisp, dry and lively.',
  },
  {
    keys: ['godello', 'valdeorras'],
    category: 'White',
    varietals: 'Godello',
    region: 'Valdeorras, Galicia, Spain',
    notes:
      'Golden straw. Ripe pear, white flower and a stony, mineral core. Full, creamy and balanced by fresh acidity.',
  },
  {
    keys: ['chardonnay', 'puligny', 'chassagne', 'meursault', 'montrachet', 'beaune blanc', 'macon', 'mâcon', 'pouilly-fuisse', 'pouilly fuisse'],
    category: 'White',
    varietals: 'Chardonnay',
    region: 'Burgundy, France',
    notes:
      'Gold with green highlights. White peach, citrus and hazelnut, with butter and toast from oak and lees. Rounded, layered and long, carried by bright acidity.',
  },
  {
    keys: ['sauternes', 'barsac', 'semillon', 'sémillon', 'botrytis', 'late harvest', 'dessert wine'],
    category: 'White',
    varietals: 'Sémillon, Sauvignon Blanc',
    region: 'Sauternes, Bordeaux, France',
    notes:
      'Deep amber-gold. Honeyed apricot, marmalade and saffron, with a saffron-and-ginger botrytis note. Lush and unctuous, balanced by a lifted, tangy finish.',
  },
  {
    keys: ['tokaji', 'tokay', 'aszú', 'aszu', 'furmint'],
    category: 'White',
    varietals: 'Furmint, Hárslevelű',
    region: 'Tokaj, Hungary',
    notes:
      'Bright amber. Dried apricot, orange marmalade and honey, with a tea-leaf note. Rich and sweet with a vivid, tangy spine.',
  },
  {
    keys: ['icewine', 'ice wine', 'eiswein'],
    category: 'White',
    varietals: 'Riesling / Vidal',
    region: 'Niagara, Canada or Germany',
    notes:
      'Bright gold. Candied citrus, lychee and honey, with a pure, concentrated fruit core. Sweet yet electric with acidity.',
  },
  {
    keys: ['sherry', 'fino', 'amontillado', 'oloroso', 'manzanilla', 'pedro ximenez', 'jerez'],
    category: 'White',
    varietals: 'Palomino',
    region: 'Jerez, Andalusia, Spain',
    notes:
      'Amber to deep mahogany depending on age. Almond, dried apricot, orange peel and a saline, yeasty edge. Dry and savoury with a long, nutty finish.',
  },
  {
    keys: ['rose', 'rosé', 'provence', 'bandol rose', 'cotes de provence'],
    category: null,
    varietals: 'Grenache, Cinsault, Mourvèdre',
    region: 'Provence, France',
    notes:
      'Pale salmon pink. Wild strawberry, redcurrant and white peach, with a light herbal note. Dry, crisp and delicate.',
  },
  {
    keys: ['barolo'],
    category: 'Red',
    varietals: 'Nebbiolo',
    region: 'Barolo DOCG, Piedmont, Italy',
    notes:
      'Garnet with a tawny rim. Rose petal, tar, dried cherry and truffle. Firm, grippy tannins, bright acidity and a long, savoury finish.',
  },
  {
    keys: ['barbaresco'],
    category: 'Red',
    varietals: 'Nebbiolo',
    region: 'Barbaresco DOCG, Piedmont, Italy',
    notes:
      'Medium garnet. Violet, red cherry, liquorice and dried herbs. Silky and perfumed, with fine tannins and a long, elegant finish.',
  },
  {
    keys: ['chianti', 'sangiovese', 'chianti classico', 'tuscan', 'supertuscan', 'bolgheri'],
    category: 'Red',
    varietals: 'Sangiovese (often with Cabernet or Merlot)',
    region: 'Tuscany, Italy',
    notes:
      'Ruby with a garnet edge. Red cherry, dried herbs, leather and tobacco. Bright acidity, fine tannins and a savoury, mouth-watering finish.',
  },
  {
    keys: ['brunello', 'montalcino', 'rosso di montalcino'],
    category: 'Red',
    varietals: 'Sangiovese Grosso',
    region: 'Brunello di Montalcino DOCG, Tuscany, Italy',
    notes:
      'Deep ruby. Black cherry, plum, violet and dried thyme, with leather and tobacco developing. Full, structured and long.',
  },
  {
    keys: ['rioja', 'tempranillo', 'ribera del duero', 'ribera', 'toro', 'vino de la tierra'],
    category: 'Red',
    varietals: 'Tempranillo (often with Garnacha)',
    region: 'Rioja / Ribera del Duero, Spain',
    notes:
      'Deep ruby. Red and black fruit, vanilla, dill and sweet spice from oak. Supple, rounded tannins and a warm, savoury finish.',
  },
  {
    keys: ['priorat', 'garnacha', 'carinena', 'cariñena', 'montsant'],
    category: 'Red',
    varietals: 'Garnacha, Cariñena',
    region: 'Priorat, Catalonia, Spain',
    notes:
      'Opaque purple. Ripe blackberry, fig, lavender and warm slate. Powerful, concentrated and velvety with a mineral, long finish.',
  },
  {
    keys: ['bierzo', 'mencia', 'mencía'],
    category: 'Red',
    varietals: 'Mencía',
    region: 'Bierzo, Castile and León, Spain',
    notes:
      'Bright ruby. Red cherry, wild herbs, violet and a light mineral note. Fresh, medium-bodied and elegant.',
  },
  {
    keys: ['douro', 'port', 'porto', 'touriga', 'tawny', 'vintage port', 'lbv'],
    category: 'Red',
    varietals: 'Touriga Nacional, Touriga Franca, Tinta Roriz',
    region: 'Douro Valley, Portugal',
    notes:
      'Deep purple-black. Blackcurrant, black plum, violet and dark chocolate, with a dusty, schist-like minerality. Rich, structured and long.',
  },
  {
    keys: ['bordeaux', 'margaux', 'pauillac', 'saint-julien', 'st julien', 'haut-medoc', 'médoc', 'medoc', 'pomerol', 'saint-emilion', 'st emilion', 'graves', 'pessac', 'saint-estephe'],
    category: 'Red',
    varietals: 'Cabernet Sauvignon, Merlot, Cabernet Franc',
    region: 'Bordeaux, France',
    notes:
      'Deep garnet. Cassis, blackberry, cedar and graphite, with pencil shavings and tobacco from oak. Medium to full-bodied with fine-grained tannins and a long, classical finish.',
  },
  {
    keys: ['burgundy', 'gevrey', 'chambolle', 'vosne', 'nuits-saint-georges', 'beaune', 'pommard', 'volnay', 'savigny', 'gevrey-chambertin', 'pinot noir'],
    category: 'Red',
    varietals: 'Pinot Noir',
    region: 'Burgundy, France',
    notes:
      'Translucent ruby. Red cherry, wild strawberry, rose and forest floor, with spice from oak. Silky, light to medium-bodied, with bright acidity and a long, perfumed finish.',
  },
  {
    keys: ['chateauneuf-du-pape', 'châteauneuf-du-pape', 'chateauneuf', 'rhone', 'rhône', 'cotes du rhone', 'côtes du rhône', 'gigondas', 'vacqueyras', 'saint-joseph', 'saint joseph', 'cornas', 'hermitage', 'crozes-hermitage'],
    category: 'Red',
    varietals: 'Grenache, Syrah, Mourvèdre',
    region: 'Rhône Valley, France',
    notes:
      'Deep ruby with a purple rim. Ripe black cherry, garrigue herbs, lavender and black pepper. Broad, velvety and generous with a warm, spicy finish.',
  },
  {
    keys: ['syrah', 'shiraz', 'barossa', 'mclaren vale', 'hunter valley', 'coonawarra'],
    category: 'Red',
    varietals: 'Syrah / Shiraz',
    region: 'Australia',
    notes:
      'Opaque purple. Jammy blackberry, black pepper, mocha and dark chocolate, with a hint of eucalyptus. Full-bodied, plush and long.',
  },
  {
    keys: ['napa', 'cabernet sauvignon', 'sonoma', 'russian river', 'paso robles', 'california', 'merlot', 'zinfandel', 'primitivo'],
    category: 'Red',
    varietals: 'Cabernet Sauvignon (often with Merlot and Petit Verdot)',
    region: 'California, USA',
    notes:
      'Deep garnet. Ripe blackcurrant, dark cherry, cedar and vanilla, with a mocha note. Full-bodied with polished tannins and a long, generous finish.',
  },
  {
    keys: ['central otago', 'new zealand pinot', 'marlborough pinot'],
    category: 'Red',
    varietals: 'Pinot Noir',
    region: 'Central Otago, New Zealand',
    notes:
      'Bright ruby. Red cherry, plum, thyme and a hint of smoke. Vibrant acidity, fine tannins and a clean, savoury finish.',
  },
  {
    keys: ['malbec', 'mendoza', 'argentina', 'catena', 'lujan de cuyo'],
    category: 'Red',
    varietals: 'Malbec',
    region: 'Mendoza, Argentina',
    notes:
      'Opaque purple. Ripe plum, blackberry and violet, with a cocoa note. Soft, generous tannins and a velvety, fruit-driven finish.',
  },
  {
    keys: ['carmenere', 'carménère', 'chile', 'maipo', 'colchagua', 'casablanca'],
    category: 'Red',
    varietals: 'Carmenère',
    region: 'Central Valley, Chile',
    notes:
      'Deep ruby. Black cherry, plum, green peppercorn and a smoky, herbal note. Medium to full-bodied with soft tannins.',
  },
  {
    keys: ['pinotage', 'stellenbosch', 'south africa', 'swartland', 'chenin blanc south africa'],
    category: 'Red',
    varietals: 'Pinotage / Cape blends',
    region: 'Stellenbosch, South Africa',
    notes:
      'Deep ruby. Ripe blackberry, plum, vanilla and a smoky, earthy note. Medium to full-bodied with rounded tannins.',
  },
  {
    keys: ['etna', 'nerello', 'frappato', 'cerasuolo', 'sicily', 'etna rosso'],
    category: 'Red',
    varietals: 'Nerello Mascalese, Frappato',
    region: 'Etna / Sicily, Italy',
    notes:
      'Pale ruby with a garnet rim. Red cherry, blood orange, dried herbs and volcanic ash. Light, taut and saline with fine tannins.',
  },
  {
    keys: ['valpolicella', 'amarone', 'ripasso', 'corvina', 'bardolino'],
    category: 'Red',
    varietals: 'Corvina, Corvinone, Rondinella',
    region: 'Valpolicella, Veneto, Italy',
    notes:
      'Deep garnet. Dried cherry, fig, cocoa and sweet spice, with a raisined note. Rich, full and velvety with a long, warm finish.',
  },
  {
    keys: ['beaujolais', 'gamay', 'morgon', 'fleurie', 'brouilly', 'coteaux du lyonnais'],
    category: 'Red',
    varietals: 'Gamay',
    region: 'Beaujolais, Burgundy, France',
    notes:
      'Bright purple-red. Red cherry, raspberry, banana and a light floral note. Juicy, low in tannin and refreshing.',
  },
  {
    keys: ['montepulciano', 'abruzzo', 'sagrantino', 'umbria', 'agiorgitiko', 'naoussa', 'xinomavro', 'assyrtiko', 'santorini'],
    category: 'Red',
    varietals: 'Montepulciano / Agiorgitiko',
    region: 'Italy or Greece',
    notes:
      'Deep ruby. Ripe red and black fruit, dried herbs and warm spice. Medium to full-bodied with rounded tannins and a savoury finish.',
  },
];

function score(entry, haystack) {
  let total = 0;
  for (const key of entry.keys) {
    if (haystack.includes(stripAccents(key).toLowerCase())) total += key.length;
  }
  return total;
}

export function lookupReference({ wineName, producer, category }) {
  const haystack = stripAccents(`${wineName ?? ''} ${producer ?? ''}`).toLowerCase();
  if (!haystack.trim()) return null;

  let best = null;
  let bestScore = 0;
  for (const entry of ENTRIES) {
    if (entry.category && entry.category !== category) continue;
    const points = score(entry, haystack);
    if (points > bestScore) {
      best = entry;
      bestScore = points;
    }
  }
  if (!best) return null;
  return { varietals: best.varietals, region: best.region, notes: best.notes };
}
