/**
 * Words that turn up on Indian restaurant bills. A word the reader was unsure of is snapped to one
 * of these only if it is a letter or two away, so "Rotj" becomes "Roti" and "Zorba" stays "Zorba".
 */
export const menuWords = `
achari adraki afghani ajwain akki aloo amritsari andhra angara appam arabiata awadhi baby badam
baingan balti banana banjara bath batata beans beer bento besan bhaji bharta bharwan bhature bhel
bhindi bhuna bhurji biryani bisi bbq black boiled bonda boondi bread brownie bun burger butter
cabbage cake cappuccino caramel carrot cashew chaap chaas chai chana chapati chapli cheese chettinad
chicken chilli chocolate chole choley chops chowmein chukka chutney coconut coffee coke cola combo
corn cream crispy cucumber curd curry cutlet dabeli dahi dal dhokla dosa double dragon dry dum egg
elaichi falafel falooda filter fish fried fries fresh fruit full gajar garlic gatte ghee ginger goan
gobi gobhi gosht gravy green grilled gulab half hakka halwa handi hara hariyali haleem honey hot
hyderabadi ice idli iced imli jalebi jaljeera jamun jeera juice kabab kadai kadhai kadhi kaju kakori
kali kashmiri kathi keema kerala kesari kebab kheer khichdi khoya kofta kolhapuri korma kulcha kulfi
kurkuri kurma laccha lababdar lachha lamb lassi lemon lemonade lime lollipop macchi machurian maggi
maharaja makhani makhanwala malabari malai manchurian mango margherita masala matar matka medu meals
meen methi milk milkshake mineral mint mirchi misal mixed mocktail momos moong mor mughlai murg murgh
mushroom mutton mysore naan navratan neer nihari nimbu noodles olive omelette onion orange paan
pakora pakoda palak paneer paniyaram papad papdi parantha paratha parotta pasta patiala pav payasam
peas pepper peri phirni phulka pickle pineapple pizza platter plain podi pongal poori prawn prawns
pudina pulao puri puttu rabdi raita rajma ras rasam rasgulla rasmalai rava red reshmi rice roast
roasted rogan roll roomali roti rumali saag sabudana salad salan salted samosa sambar sandwich
schezwan seekh sev shahi shake shami shawarma sheera shorba soda soup soya spicy spinach spring
steamed strawberry sugarcane surmai sweet szechwan tadka tandoori tawa tea thali thukpa tikka tikki
toast tomato triple undhiyu upma uttapam vada vanilla vangi varuval veg vegetable vermicelli vindaloo
virgin water white xacuti yellow
`
  .trim()
  .split(/\s+/);

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const known = new Set(menuWords);

/** The menu word this was probably meant to be, or the word unchanged if there is no clear one. */
export function snapToMenu(word: string): string {
  const plain = word.toLowerCase();
  if (plain.length < 4 || known.has(plain) || !/^[a-z|;:!1]+$/.test(plain)) return word;
  const allowed = plain.length >= 7 ? 2 : 1;
  const near = menuWords
    .map((menuWord) => ({ menuWord, off: distance(plain, menuWord) }))
    .filter(({ menuWord, off }) => off <= allowed && menuWord.length >= 4)
    .sort((a, b) => a.off - b.off);
  if (near.length === 0 || (near.length > 1 && near[1].off === near[0].off)) return word;
  const match = near[0].menuWord;
  if (word === word.toUpperCase()) return match.toUpperCase();
  return /^.?[A-Z]/.test(word) ? match[0].toUpperCase() + match.slice(1) : match;
}
