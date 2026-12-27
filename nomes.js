'use strict';
// O nome original, em japonês, como aparece nas placas, e a tradução dele quando o nome do app não é em português.
// Este arquivo só define dados e funções. Carrega depois de data.js e antes de app.js.
// A chave é o nome do lugar em data.js, que não muda: as visitas são guardadas por ele.
const NOMES = {
  // Tóquio
  'Senso-ji': ['浅草寺', 'Templo de Asakusa'], 'Santuário Meiji': ['明治神宮'], 'Cruzamento de Shibuya': ['渋谷スクランブル交差点'],
  'Shinjuku Gyoen': ['新宿御苑', 'Jardim Imperial de Shinjuku'], 'Tokyo Skytree': ['東京スカイツリー', 'Torre Skytree de Tóquio'], 'Tokyo Tower': ['東京タワー', 'Torre de Tóquio'],
  'Parque Ueno': ['上野恩賜公園'], 'teamLab Planets': ['チームラボプラネッツ', 'Museu de arte digital teamLab'], 'teamLab Borderless': ['チームラボボーダレス', 'Museu de arte digital teamLab'],
  'Museu Ghibli': ['三鷹の森ジブリ美術館', 'Museu Ghibli da Floresta de Mitaka'], 'Tokyo DisneySea': ['東京ディズニーシー'], 'Sunshine City': ['サンシャインシティ'], 'Yanaka Ginza': ['谷中銀座', 'Rua comercial de Yanaka'],
  'Mercado externo de Tsukiji': ['築地場外市場'], 'Omoide Yokocho': ['思い出横丁', 'Beco das Lembranças'], 'Ameyoko': ['アメ横', 'Rua de comércio Ameyoko'],
  'Akihabara': ['秋葉原'], 'Rua Takeshita': ['竹下通り'], 'Ginza': ['銀座'], 'Nakano Broadway': ['中野ブロードウェイ', 'Galeria Broadway de Nakano'],
  // Shibuya e Harajuku
  'Shibuya Sky': ['渋谷スカイ', 'Mirante Shibuya Sky'], 'Parque Yoyogi': ['代々木公園'], 'Nonbei Yokocho': ['のんべい横丁', 'Beco dos Beberrões'],
  'Harajuku Gyoza Lou': ['原宿餃子樓', 'Casa de guioza de Harajuku'], 'Miyashita Park': ['ミヤシタパーク', 'Parque Miyashita'], 'Shibuya Parco': ['渋谷パルコ'],
  'Shibuya 109': ['渋谷109'], 'Cat Street': ['キャットストリート', 'Rua dos Gatos'], 'Omotesando': ['表参道', 'Avenida de entrada do santuário'],
  // Quioto
  'Fushimi Inari Taisha': ['伏見稲荷大社', 'Grande Santuário Inari de Fushimi'], 'Kiyomizu-dera': ['清水寺', 'Templo da Água Pura'], 'Kinkaku-ji': ['金閣寺', 'Templo do Pavilhão Dourado'],
  'Bosque de bambu de Arashiyama': ['竹林の小径'], 'Gion': ['祇園', 'Bairro das gueixas'], 'Castelo Nijo': ['二条城'], 'Ginkaku-ji': ['銀閣寺', 'Templo do Pavilhão Prateado'],
  'Caminho do Filósofo': ['哲学の道'], 'To-ji': ['東寺', 'Templo do Leste'], 'Mercado Nishiki': ['錦市場'], 'Pontocho': ['先斗町'],
  'Ruas Teramachi e Shinkyogoku': ['寺町通・新京極通'],
  // Fushimi Inari e Higashiyama
  'Tofuku-ji': ['東福寺', 'Templo Tofuku'], 'Sanjusangen-do': ['三十三間堂', 'Salão dos 33 vãos'], 'Pagode Yasaka (Hokan-ji)': ['八坂の塔（法観寺）'], 'Kodai-ji': ['高台寺', 'Templo Kodai'],
  'Santuário Yasaka': ['八坂神社'], 'Parque Maruyama': ['円山公園'], 'Chion-in': ['知恩院', 'Templo Chion'], 'Kennin-ji': ['建仁寺', 'Templo Kennin'],
  'Ninenzaka e Sannenzaka': ['二年坂・三年坂', 'Ladeira dos Dois Anos e Ladeira dos Três Anos'],
  // Arashiyama
  'Tenryu-ji': ['天龍寺', 'Templo do Dragão Celestial'], 'Ponte Togetsukyo': ['渡月橋'], 'Parque dos Macacos Iwatayama': ['嵐山モンキーパークいわたやま'], 'Okochi Sanso': ['大河内山荘庭園', 'Jardim da Vila Okochi'],
  'Jojakko-ji': ['常寂光寺', 'Templo Jojakko'], 'Gio-ji': ['祇王寺', 'Templo Gio'], 'Adashino Nenbutsu-ji': ['あだし野念仏寺', 'Templo Nenbutsu de Adashino'], 'Daikaku-ji': ['大覚寺', 'Templo Daikaku'],
  'Trem panorâmico Sagano': ['嵯峨野トロッコ列車'], 'Floresta de Quimonos': ['キモノフォレスト'], 'Rua principal de Arashiyama': ['嵐山商店街'],
  // Kinkaku-ji
  'Ryoan-ji': ['龍安寺', 'Templo do Dragão Tranquilo'], 'Ninna-ji': ['仁和寺', 'Templo Ninna'], 'Myoshin-ji': ['妙心寺', 'Templo Myoshin'], 'Kitano Tenmangu': ['北野天満宮', 'Santuário Tenmangu de Kitano'],
  'Daitoku-ji': ['大徳寺', 'Templo da Grande Virtude'], 'Santuário Imamiya': ['今宮神社'], 'Aburi mochi do Imamiya': ['あぶり餅', 'Bolinho de arroz na brasa'], 'Kamishichiken': ['上七軒', 'As Sete Casas de Cima'],
  // Osaka
  'Castelo de Osaka': ['大阪城'], 'Tsutenkaku e Shinsekai': ['通天閣・新世界', 'Torre Tsutenkaku e bairro Novo Mundo'], 'Umeda Sky Building': ['梅田スカイビル', 'Edifício Sky de Umeda'], 'Aquário Kaiyukan': ['海遊館'],
  'Universal Studios Japan': ['ユニバーサル・スタジオ・ジャパン', 'Parque da Universal'], 'Shitenno-ji': ['四天王寺', 'Templo dos Quatro Reis Celestiais'], 'Sumiyoshi Taisha': ['住吉大社', 'Grande Santuário Sumiyoshi'],
  'Dotonbori': ['道頓堀', 'Canal Dotonbori'], 'Mercado Kuromon': ['黒門市場'], 'Shinsaibashi-suji': ['心斎橋筋商店街', 'Rua comercial de Shinsaibashi'], 'Den Den Town': ['でんでんタウン', 'Bairro dos eletrônicos'],
  // Nara
  'Todai-ji': ['東大寺', 'Grande Templo do Leste'], 'Parque de Nara': ['奈良公園'], 'Kasuga Taisha': ['春日大社', 'Grande Santuário Kasuga'], 'Kofuku-ji': ['興福寺', 'Templo Kofuku'], 'Jardim Isuien': ['依水園'],
  'Naramachi': ['ならまち', 'Bairro antigo de Nara'], 'Nakatanidou': ['中谷堂', 'Loja de mochi Nakatani'], 'Rua Higashimuki': ['東向商店街'],
  // Hiroshima e Miyajima
  'Cúpula da Bomba Atômica': ['原爆ドーム'], 'Museu Memorial da Paz': ['広島平和記念資料館'], 'Parque Memorial da Paz': ['広島平和記念公園'], 'Castelo de Hiroshima': ['広島城'], 'Jardim Shukkeien': ['縮景園'], 'Santuário Itsukushima (Miyajima)': ['厳島神社'],
  'Daisho-in (Miyajima)': ['大聖院', 'Templo Daisho'], 'Okonomimura': ['お好み村', 'Vila do okonomiyaki'], 'Rua Hondori': ['広島本通商店街'],
  // Hakone
  'Santuário de Hakone': ['箱根神社'], 'Museu ao Ar Livre': ['彫刻の森美術館'], 'Owakudani': ['大涌谷', 'Grande Vale Fervente'], 'Parque Gora': ['箱根強羅公園'], 'Museu Pola': ['ポーラ美術館'],
  'Posto de controle de Hakone': ['箱根関所'], 'Rua comercial de Hakone-Yumoto': ['箱根湯本商店街'],
  // Monte Fuji
  'Pagode Chureito': ['忠霊塔（新倉山浅間公園）'], 'Parque Oishi': ['大石公園'], 'Teleférico Mt. Fuji Panoramic': ['富士山パノラマロープウェイ'], 'Oshino Hakkai': ['忍野八海', 'As Oito Lagoas de Oshino'],
  'Kitaguchi Hongu Fuji Sengen': ['北口本宮冨士浅間神社', 'Santuário Sengen da entrada norte do Fuji'], 'Fuji-Q Highland': ['富士急ハイランド', 'Parque de diversões Fuji-Q'],
  // Kamakura
  'Grande Buda (Kotoku-in)': ['鎌倉大仏（高徳院）'], 'Hase-dera': ['長谷寺', 'Templo de Hase'], 'Tsurugaoka Hachimangu': ['鶴岡八幡宮', 'Santuário Hachiman de Tsurugaoka'], 'Hokoku-ji': ['報国寺', 'Templo Hokoku'],
  'Kencho-ji': ['建長寺', 'Templo Kencho'], 'Zeniarai Benten': ['銭洗弁財天', 'Santuário Benten de lavar dinheiro'], 'Enoshima': ['江の島', 'Ilha Enoshima'], 'Rua Komachi': ['小町通り'],
  // Nikko
  'Toshogu': ['日光東照宮', 'Santuário Toshogu'], 'Ponte Shinkyo': ['神橋'], 'Rinno-ji': ['輪王寺', 'Templo Rinno'], 'Kanmangafuchi': ['憾満ヶ淵', 'Garganta Kanman'], 'Cachoeira Kegon': ['華厳ノ滝'], 'Lago Chuzenji': ['中禅寺湖'],
  // Yokohama
  'Red Brick Warehouse': ['横浜赤レンガ倉庫', 'Armazéns de Tijolo Vermelho'], 'Cup Noodles Museum': ['カップヌードルミュージアム', 'Museu do Cup Noodles'], 'Landmark Tower': ['横浜ランドマークタワー', 'Torre Landmark'],
  'Parque Yamashita': ['山下公園'], 'Jardim Sankeien': ['三溪園'], 'Chinatown': ['横浜中華街', 'Bairro chinês'], 'Museu do Ramen de Shin-Yokohama': ['新横浜ラーメン博物館'],
  // Kanazawa
  'Jardim Kenrokuen': ['兼六園'], 'Castelo de Kanazawa': ['金沢城公園'], 'Museu de Arte do Século 21': ['金沢21世紀美術館'], 'Higashi Chaya': ['ひがし茶屋街', 'Bairro das casas de chá do leste'],
  'Nagamachi': ['長町武家屋敷跡', 'Bairro das casas de samurais'], 'Myoryu-ji': ['妙立寺', 'Templo Myoryu, o "templo ninja"'], 'Mercado Omicho': ['近江町市場'],
  // Takayama e Shirakawa-go
  'Sanmachi Suji': ['さんまち通り', 'Ruas antigas de Takayama'], 'Takayama Jinya': ['高山陣屋', 'Antiga sede do governo'], 'Hida no Sato': ['飛騨の里', 'Aldeia de Hida'], 'Shirakawa-go': ['白川郷', 'Aldeia de Shirakawa'],
  'Mercado matinal Miyagawa': ['宮川朝市'],
  // Nagoia
  'Castelo de Nagoia': ['名古屋城'], 'Santuário Atsuta': ['熱田神宮'], 'Museu Toyota da Indústria': ['トヨタ産業技術記念館'], 'SCMaglev e Railway Park': ['リニア・鉄道館', 'Museu dos trens'], 'Oasis 21': ['オアシス21'],
  'Osu Kannon e galerias de Osu': ['大須観音・大須商店街'],
  // Kobe
  'Kobe Port Tower': ['神戸ポートタワー', 'Torre do Porto de Kobe'], 'Kitano Ijinkan': ['北野異人館街', 'Bairro das casas estrangeiras'], 'Jardins de Ervas Nunobiki': ['神戸布引ハーブ園'], 'Santuário Ikuta': ['生田神社'],
  'Arima Onsen': ['有馬温泉', 'Águas termais de Arima'], 'Nankinmachi': ['南京町', 'Bairro chinês de Kobe'],
  // Himeji
  'Castelo de Himeji': ['姫路城'], 'Jardim Koko-en': ['好古園'], 'Engyo-ji': ['圓教寺', 'Templo Engyo'], 'Rua Miyuki': ['みゆき通り'],
  // Fukuoka
  'Parque Ohori': ['大濠公園'], 'Santuário Kushida': ['櫛田神社'], 'Dazaifu Tenmangu': ['太宰府天満宮', 'Santuário Tenmangu de Dazaifu'], 'Fukuoka Tower': ['福岡タワー', 'Torre de Fukuoka'],
  'Tocho-ji': ['東長寺'], 'Barracas yatai de Nakasu': ['中洲屋台'], 'Canal City Hakata': ['キャナルシティ博多', 'Shopping Canal City'], 'Tenjin': ['天神'],
  // Sapporo e Otaru
  'Parque Odori': ['大通公園'], 'Torre de TV de Sapporo': ['さっぽろテレビ塔'], 'Museu da Cerveja Sapporo': ['サッポロビール博物館'], 'Santuário de Hokkaido': ['北海道神宮'], 'Monte Moiwa': ['藻岩山'], 'Canal de Otaru': ['小樽運河'],
  'Mercado Nijo': ['二条市場'], 'Susukino': ['すすきの'], 'Tanukikoji': ['狸小路商店街', 'Rua comercial do Tanuki'],
};
// As lojas de data.js e as redes que aparecem em "Perto de mim". [nome conhecido, nome na fachada]
const REDES = [
  ['Don Quijote', 'ドン・キホーテ'], ['Uniqlo', 'ユニクロ'], ['GU', 'ジーユー'], ['Muji', '無印良品'], ['Daiso', 'ダイソー'], ['Seria', 'セリア'], ['3COINS', 'スリーコインズ'], ['Standard Products', 'スタンダードプロダクツ'],
  ['Loft', 'ロフト'], ['Hands (Tokyu Hands)', 'ハンズ'], ['Bic Camera', 'ビックカメラ'], ['Yodobashi Camera', 'ヨドバシカメラ'], ['Yamada Denki', 'ヤマダデンキ'], ['Matsumoto Kiyoshi', 'マツモトキヨシ'], ['Sundrug', 'サンドラッグ'],
  ['Welcia', 'ウエルシア'], ['Daikoku Drug', 'ダイコクドラッグ'], ['Cosme Store', 'アットコスメストア'], ['Pokémon Center', 'ポケモンセンター'], ['Nintendo', 'ニンテンドー'], ['Jump Shop', 'ジャンプショップ'],
  ['Donguri Kyowakoku (Ghibli)', 'どんぐり共和国'], ['Sanrio', 'サンリオ'], ['Kiddy Land', 'キデイランド'], ['Animate', 'アニメイト'], ['Mandarake', 'まんだらけ'], ['Book Off', 'ブックオフ'], ['Tower Records', 'タワーレコード'],
  ['Itoya', '伊東屋'], ['ABC-Mart', 'ABCマート'], ['Onitsuka Tiger', 'オニツカタイガー'], ['Beams', 'ビームス'], ['2nd Street', 'セカンドストリート'], ['Aeon', 'イオン'],
  ['7-Eleven', 'セブン-イレブン'], ['7-Eleven', 'セブンイレブン'], ['FamilyMart', 'ファミリーマート'], ['Lawson', 'ローソン'], ['MiniStop', 'ミニストップ'], ['Daily Yamazaki', 'デイリーヤマザキ'], ['NewDays', 'ニューデイズ'], ['Seicomart', 'セイコーマート'],
  ['Tsuruha Drug', 'ツルハドラッグ'], ['Sugi Pharmacy', 'スギ薬局'], ['Cocokara Fine', 'ココカラファイン'], ['Tomod\'s', 'トモズ'], ['Correio', '郵便局'],
];
const LOJAS_JP = Object.fromEntries(REDES.map(([nome, jp]) => [nome.toLowerCase(), jp]).reverse());

const emJapones = s => /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/.test(s || '');
const nomeOriginal = nome => NOMES[nome]?.[0] || '';
const traducaoDe = nome => NOMES[nome]?.[1] || '';
const lojaOriginal = loja => LOJAS_JP[String(loja || '').trim().toLowerCase()] || '';
// Do OpenStreetMap vem o nome da fachada e, às vezes, o nome em letras nossas. Sem ele, usa o da rede, se for conhecida.
// "ライオン" (Lion) termina em "イオン" (Aeon) e não é a mesma loja: a rede tem de vir no começo do nome ou depois de espaço ou letra nossa.
const daRede = (jp, rede) => rede === '郵便局' ? jp.endsWith(rede) : jp.split(rede).length > 1 && /(^|[\sA-Za-z])$/.test(jp.split(rede)[0]);
function nomesOsm(t, padrao = '') {
  const jp = [t.name, t['name:ja'], t.brand, t['brand:ja']].find(emJapones) || '';
  const latino = ['name:pt', 'name:en', 'brand:en', 'int_name', 'name:ja-Latn', 'name:ja_rm', 'name', 'brand'].map(k => t[k]).find(v => v && !emJapones(v));
  const nome = latino || REDES.find(r => daRede(jp, r[1]))?.[0] || padrao || jp;
  return { nome, ...(jp && jp !== nome ? { jp } : {}) };
}
// Lojas guardadas por versões antigas do app vinham como "Nome (日本語)" ou só em japonês.
function separarNome(i, loja = '') {
  if (i.jp || !emJapones(i.nome)) return i;
  const p = i.nome.match(/^([^(]+) \((.+)\)$/);
  if (p && !emJapones(p[1])) return { ...i, nome: p[1], jp: p[2] };
  return { ...i, ...nomesOsm({ name: i.nome }, loja) };
}
// O nome que um lugar achado na busca (Nominatim) tem em japonês.
const originalAchado = a => [a.namedetails?.['name:ja'], a.namedetails?.name, a.name].find(emJapones) || '';
// Lugar pronto para a tela: com o nome original e a tradução, venha de onde vier.
const comOriginal = l => ({ ...l, jp: l.jp || nomeOriginal(l.nome), traducao: traducaoDe(l.nome) });
// O pedaço de tela com o nome original. esc() vem de app.js.
const emOriginal = jp => jp ? `<span class="jp" lang="ja">${esc(jp)}</span>` : '';
if (typeof module !== 'undefined') module.exports = { NOMES, REDES, nomesOsm, separarNome, emJapones };
