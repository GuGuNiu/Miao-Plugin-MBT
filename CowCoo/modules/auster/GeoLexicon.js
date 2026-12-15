const Country_Spec_List = [
  { code: "CN", zhName: "中国", aliases: ["中国", "中华人民共和国", "china", "prc", "cn"] },
  { code: "HK", zhName: "香港", aliases: ["香港", "中国香港", "hong kong", "hongkong", "hk"] },
  { code: "MO", zhName: "澳门", aliases: ["澳门", "中国澳门", "macau", "macao", "mo"] },
  { code: "TW", zhName: "台湾", aliases: ["台湾", "中国台湾", "臺灣", "taiwan", "tw"] },
  { code: "KR", zhName: "韩国", aliases: ["韩国", "南韩", "大韩民国", "south korea", "korea", "republic of korea", "kr"] },
  { code: "KP", zhName: "朝鲜", aliases: ["朝鲜", "北韩", "north korea", "kp"] },
  { code: "JP", zhName: "日本", aliases: ["日本", "japan", "jp"] },
  { code: "US", zhName: "美国", aliases: ["美国", "美利坚合众国", "united states", "united states of america", "usa", "us"] },
  { code: "CA", zhName: "加拿大", aliases: ["加拿大", "canada", "ca"] },
  { code: "GB", zhName: "英国", aliases: ["英国", "联合王国", "united kingdom", "great britain", "britain", "england", "uk", "gb"] },
  { code: "AU", zhName: "澳大利亚", aliases: ["澳大利亚", "澳洲", "australia", "au"] },
  { code: "NZ", zhName: "新西兰", aliases: ["新西兰", "纽西兰", "new zealand", "nz"] },
  { code: "FR", zhName: "法国", aliases: ["法国", "france", "fr"] },
  { code: "DE", zhName: "德国", aliases: ["德国", "germany", "de"] },
  { code: "SG", zhName: "新加坡", aliases: ["新加坡", "狮城", "singapore", "sg"] },
  { code: "TH", zhName: "泰国", aliases: ["泰国", "thailand", "th"] },
  { code: "MY", zhName: "马来西亚", aliases: ["马来西亚", "大马", "malaysia", "my"] },
  { code: "VN", zhName: "越南", aliases: ["越南", "vietnam", "viet nam", "vn"] },
  { code: "PH", zhName: "菲律宾", aliases: ["菲律宾", "philippines", "ph"] },
  { code: "ID", zhName: "印度尼西亚", aliases: ["印度尼西亚", "印尼", "indonesia", "id"] },
  { code: "IN", zhName: "印度", aliases: ["印度", "india", "in"] },
  { code: "RU", zhName: "俄罗斯", aliases: ["俄罗斯", "俄国", "russia", "russian federation", "ru"] },
  { code: "IT", zhName: "意大利", aliases: ["意大利", "italy", "it"] },
  { code: "ES", zhName: "西班牙", aliases: ["西班牙", "spain", "es"] },
  { code: "PT", zhName: "葡萄牙", aliases: ["葡萄牙", "portugal", "pt"] },
  { code: "NL", zhName: "荷兰", aliases: ["荷兰", "netherlands", "nl"] },
  { code: "CH", zhName: "瑞士", aliases: ["瑞士", "switzerland", "ch"] },
  { code: "SE", zhName: "瑞典", aliases: ["瑞典", "sweden", "se"] },
  { code: "NO", zhName: "挪威", aliases: ["挪威", "norway", "no"] },
  { code: "FI", zhName: "芬兰", aliases: ["芬兰", "finland", "fi"] },
  { code: "DK", zhName: "丹麦", aliases: ["丹麦", "denmark", "dk"] },
  { code: "IE", zhName: "爱尔兰", aliases: ["爱尔兰", "ireland", "ie"] },
  { code: "AE", zhName: "阿联酋", aliases: ["阿联酋", "阿拉伯联合酋长国", "united arab emirates", "uae", "ae"] },
  { code: "SA", zhName: "沙特阿拉伯", aliases: ["沙特阿拉伯", "沙特", "saudi arabia", "sa"] },
  { code: "TR", zhName: "土耳其", aliases: ["土耳其", "turkey", "türkiye", "turkiye", "tr"] },
  { code: "BR", zhName: "巴西", aliases: ["巴西", "brazil", "br"] },
  { code: "MX", zhName: "墨西哥", aliases: ["墨西哥", "mexico", "mx"] },
  { code: "AR", zhName: "阿根廷", aliases: ["阿根廷", "argentina", "ar"] },
  { code: "ZA", zhName: "南非", aliases: ["南非", "south africa", "za"] },
  { code: "EG", zhName: "埃及", aliases: ["埃及", "egypt", "eg"] }
];

const Country_By_Code_Map = new Map(Country_Spec_List.map((spec) => [spec.code, spec]));
const Country_By_Alias_Map = new Map();
const Country_Prefix_List = [];

for (const spec of Country_Spec_List) {
  for (const alias of spec.aliases) {
    const key = alias.toLowerCase();
    if (!Country_By_Alias_Map.has(key)) Country_By_Alias_Map.set(key, spec);
    if (alias.length >= 2 && !/^[a-z]{2}$/i.test(alias)) {
      Country_Prefix_List.push({ alias, key, spec });
    }
  }
}
Country_Prefix_List.sort((left, right) => right.alias.length - left.alias.length);

export const Cn_Domain_Code_Set = new Set(["CN", "HK", "MO", "TW"]);

const Cn_Province_Seed = [
  { name: "河北", suffixes: ["省"], examples: ["石家庄", "唐山"] },
  { name: "山西", suffixes: ["省"], examples: ["太原", "大同"] },
  { name: "辽宁", suffixes: ["省"], examples: ["沈阳", "大连"] },
  { name: "吉林", suffixes: ["省"], examples: ["长春", "吉林市"] },
  { name: "黑龙江", suffixes: ["省"], examples: ["哈尔滨", "齐齐哈尔"] },
  { name: "江苏", suffixes: ["省"], examples: ["南京", "苏州"] },
  { name: "浙江", suffixes: ["省"], examples: ["杭州", "宁波"] },
  { name: "安徽", suffixes: ["省"], examples: ["合肥", "芜湖"] },
  { name: "福建", suffixes: ["省"], examples: ["福州", "厦门"] },
  { name: "江西", suffixes: ["省"], examples: ["南昌", "赣州"] },
  { name: "山东", suffixes: ["省"], examples: ["济南", "青岛"] },
  { name: "河南", suffixes: ["省"], examples: ["郑州", "洛阳"] },
  { name: "湖北", suffixes: ["省"], examples: ["武汉", "宜昌"] },
  { name: "湖南", suffixes: ["省"], examples: ["长沙", "岳阳"] },
  { name: "广东", suffixes: ["省"], examples: ["广州", "深圳"] },
  { name: "海南", suffixes: ["省"], examples: ["海口", "三亚"] },
  { name: "四川", suffixes: ["省"], examples: ["成都", "绵阳"] },
  { name: "贵州", suffixes: ["省"], examples: ["贵阳", "遵义"] },
  { name: "云南", suffixes: ["省"], examples: ["昆明", "大理"] },
  { name: "陕西", suffixes: ["省"], examples: ["西安", "咸阳"] },
  { name: "甘肃", suffixes: ["省"], examples: ["兰州", "天水"] },
  { name: "青海", suffixes: ["省"], examples: ["西宁", "格尔木"] },
  { name: "台湾", suffixes: ["省"], aliases: ["臺灣", "臺灣省"], examples: ["台北", "高雄"] },
  { name: "内蒙古", suffixes: ["自治区"], examples: ["呼和浩特", "包头"] },
  { name: "广西", suffixes: ["自治区", "壮族自治区"], examples: ["南宁", "桂林"] },
  { name: "西藏", suffixes: ["自治区"], examples: ["拉萨", "日喀则"] },
  { name: "宁夏", suffixes: ["自治区", "回族自治区"], examples: ["银川", "中卫"] },
  { name: "新疆", suffixes: ["自治区", "维吾尔自治区"], examples: ["乌鲁木齐", "喀什"] }
];

const Foreign_Region_Seed = [
  { name: "新南威尔士州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["new south wales", "nsw", "新南威尔士", "新南威尔士州"], examples: ["悉尼", "纽卡斯尔"] },
  { name: "昆士兰州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["queensland", "qld", "昆士兰", "昆士兰州"], examples: ["布里斯班", "黄金海岸"] },
  { name: "维多利亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["vic", "维多利亚州"], examples: ["墨尔本", "吉朗"] },
  { name: "西澳大利亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["western australia", "wa", "西澳大利亚", "西澳大利亚州", "西澳"], examples: ["珀斯", "弗里曼特尔"] },
  { name: "南澳大利亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["south australia", "南澳大利亚", "南澳大利亚州", "南澳"], examples: ["阿德莱德", "芒特甘比尔"] },
  { name: "塔斯马尼亚州", kindLabel: "澳大利亚的州级行政区", countryCode: "AU", aliases: ["tasmania", "tas", "塔斯马尼亚", "塔斯马尼亚州"], examples: ["霍巴特", "朗塞斯顿"] },
  { name: "北领地", kindLabel: "澳大利亚的领地行政区", countryCode: "AU", aliases: ["northern territory", "nt", "北领地"], examples: ["达尔文", "爱丽丝泉"] },
  { name: "加利福尼亚州", kindLabel: "美国的州级行政区", countryCode: "US", aliases: ["california", "加州", "加利福尼亚", "加利福尼亚州"], examples: ["萨克拉门托", "洛杉矶"] },
  { name: "得克萨斯州", kindLabel: "美国的州级行政区", countryCode: "US", aliases: ["texas", "tx", "得州", "德州", "得克萨斯", "得克萨斯州", "德克萨斯州"], examples: ["奥斯汀", "休斯顿"] },
  { name: "佛罗里达州", kindLabel: "美国的州级行政区", countryCode: "US", aliases: ["florida", "fl", "佛州", "佛罗里达", "佛罗里达州"], examples: ["塔拉哈西", "迈阿密"] },
  { name: "安大略省", kindLabel: "加拿大的省级行政区", countryCode: "CA", aliases: ["ontario", "安大略", "安大略省"], examples: ["多伦多", "渥太华"] },
  { name: "不列颠哥伦比亚省", kindLabel: "加拿大的省级行政区", countryCode: "CA", aliases: ["british columbia", "bc", "不列颠哥伦比亚", "不列颠哥伦比亚省", "卑诗省"], examples: ["维多利亚", "温哥华"] },
  { name: "阿尔伯塔省", kindLabel: "加拿大的省级行政区", countryCode: "CA", aliases: ["alberta", "阿尔伯塔", "阿尔伯塔省"], examples: ["埃德蒙顿", "卡尔加里"] },
  { name: "北海道", kindLabel: "日本的都道府县行政区", countryCode: "JP", aliases: ["hokkaido", "北海道"], examples: ["札幌", "函馆"] },
  { name: "冲绳县", kindLabel: "日本的都道府县行政区", countryCode: "JP", aliases: ["okinawa", "冲绳", "冲绳县"], examples: ["那霸", "石垣"] }
];

const Blocked_Region_Map = new Map();
const Cn_Province_Prefix_List = [];

for (const item of Cn_Province_Seed) {
  const entry = {
    name: item.name,
    kindLabel: "省级行政区",
    countryCode: "CN",
    capital: item.examples[0],
    examples: item.examples
  };
  const keys = [item.name, ...item.suffixes.map((suffix) => item.name + suffix), ...(item.aliases ?? [])];
  for (const key of keys) {
    Blocked_Region_Map.set(key.toLowerCase(), entry);
    Cn_Province_Prefix_List.push({ prefix: key, entry });
  }
}
Cn_Province_Prefix_List.sort((left, right) => right.prefix.length - left.prefix.length);

for (const item of Foreign_Region_Seed) {
  const entry = {
    name: item.name,
    kindLabel: item.kindLabel,
    countryCode: item.countryCode,
    capital: item.examples[0],
    examples: item.examples
  };
  for (const alias of item.aliases) {
    Blocked_Region_Map.set(alias.toLowerCase(), entry);
  }
}

const City_Abbrev_Map = new Map(Object.entries({
  nyc: { displayName: "纽约", englishPlace: "New York", countryCode: "US", qualifier: "美国" },
  la: { displayName: "洛杉矶", englishPlace: "Los Angeles", countryCode: "US", qualifier: "美国" },
  sf: { displayName: "旧金山", englishPlace: "San Francisco", countryCode: "US", qualifier: "美国" },
  dc: { displayName: "华盛顿", englishPlace: "Washington", countryCode: "US", qualifier: "美国" },
  chi: { displayName: "芝加哥", englishPlace: "Chicago", countryCode: "US", qualifier: "美国" },
  ord: { displayName: "芝加哥", englishPlace: "Chicago", countryCode: "US", qualifier: "美国" },
  sea: { displayName: "西雅图", englishPlace: "Seattle", countryCode: "US", qualifier: "美国" },
  bos: { displayName: "波士顿", englishPlace: "Boston", countryCode: "US", qualifier: "美国" },
  syd: { displayName: "悉尼", englishPlace: "Sydney", countryCode: "AU", qualifier: "澳大利亚" },
  mel: { displayName: "墨尔本", englishPlace: "Melbourne", countryCode: "AU", qualifier: "澳大利亚" },
  bne: { displayName: "布里斯班", englishPlace: "Brisbane", countryCode: "AU", qualifier: "澳大利亚" },
  per: { displayName: "珀斯", englishPlace: "Perth", countryCode: "AU", qualifier: "澳大利亚" },
  adl: { displayName: "阿德莱德", englishPlace: "Adelaide", countryCode: "AU", qualifier: "澳大利亚" },
  akl: { displayName: "奥克兰", englishPlace: "Auckland", countryCode: "NZ", qualifier: "新西兰" },
  ldn: { displayName: "伦敦", englishPlace: "London", countryCode: "GB", qualifier: "英国" },
  lon: { displayName: "伦敦", englishPlace: "London", countryCode: "GB", qualifier: "英国" },
  par: { displayName: "巴黎", englishPlace: "Paris", countryCode: "FR", qualifier: "法国" },
  ber: { displayName: "柏林", englishPlace: "Berlin", countryCode: "DE", qualifier: "德国" },
  fra: { displayName: "法兰克福", englishPlace: "Frankfurt", countryCode: "DE", qualifier: "德国" },
  muc: { displayName: "慕尼黑", englishPlace: "Munich", countryCode: "DE", qualifier: "德国" },
  rom: { displayName: "罗马", englishPlace: "Rome", countryCode: "IT", qualifier: "意大利" },
  mil: { displayName: "米兰", englishPlace: "Milan", countryCode: "IT", qualifier: "意大利" },
  mad: { displayName: "马德里", englishPlace: "Madrid", countryCode: "ES", qualifier: "西班牙" },
  bcn: { displayName: "巴塞罗那", englishPlace: "Barcelona", countryCode: "ES", qualifier: "西班牙" },
  ams: { displayName: "阿姆斯特丹", englishPlace: "Amsterdam", countryCode: "NL", qualifier: "荷兰" },
  zrh: { displayName: "苏黎世", englishPlace: "Zurich", countryCode: "CH", qualifier: "瑞士" },
  tyo: { displayName: "东京", englishPlace: "Tokyo", countryCode: "JP", qualifier: "日本" },
  osa: { displayName: "大阪", englishPlace: "Osaka", countryCode: "JP", qualifier: "日本" },
  kyo: { displayName: "京都", englishPlace: "Kyoto", countryCode: "JP", qualifier: "日本" },
  ngo: { displayName: "名古屋", englishPlace: "Nagoya", countryCode: "JP", qualifier: "日本" },
  fuk: { displayName: "福冈", englishPlace: "Fukuoka", countryCode: "JP", qualifier: "日本" },
  cts: { displayName: "札幌", englishPlace: "Sapporo", countryCode: "JP", qualifier: "日本" },
  sel: { displayName: "首尔", englishPlace: "Seoul", countryCode: "KR", qualifier: "韩国" },
  icn: { displayName: "仁川", englishPlace: "Incheon", countryCode: "KR", qualifier: "韩国" },
  pus: { displayName: "釜山", englishPlace: "Busan", countryCode: "KR", qualifier: "韩国" },
  cju: { displayName: "济州", englishPlace: "Jeju", countryCode: "KR", qualifier: "韩国" },
  sin: { displayName: "新加坡", englishPlace: "Singapore", countryCode: "SG", qualifier: "新加坡" },
  bkk: { displayName: "曼谷", englishPlace: "Bangkok", countryCode: "TH", qualifier: "泰国" },
  kul: { displayName: "吉隆坡", englishPlace: "Kuala Lumpur", countryCode: "MY", qualifier: "马来西亚" },
  dxb: { displayName: "迪拜", englishPlace: "Dubai", countryCode: "AE", qualifier: "阿联酋" },
  yyz: { displayName: "多伦多", englishPlace: "Toronto", countryCode: "CA", qualifier: "加拿大" },
  yvr: { displayName: "温哥华", englishPlace: "Vancouver", countryCode: "CA", qualifier: "加拿大" },
  yul: { displayName: "蒙特利尔", englishPlace: "Montreal", countryCode: "CA", qualifier: "加拿大" },
  hk: { displayName: "香港", englishPlace: "Hong Kong", countryCode: "HK", qualifier: "中国" },
  hkg: { displayName: "香港", englishPlace: "Hong Kong", countryCode: "HK", qualifier: "中国" },
  mo: { displayName: "澳门", englishPlace: "Macau", countryCode: "MO", qualifier: "中国" },
  mfm: { displayName: "澳门", englishPlace: "Macau", countryCode: "MO", qualifier: "中国" },
  tpe: { displayName: "台北", englishPlace: "Taipei", countryCode: "TW", qualifier: "台湾" },
  khh: { displayName: "高雄", englishPlace: "Kaohsiung", countryCode: "TW", qualifier: "台湾" },
  bj: { displayName: "北京", englishPlace: "Beijing", countryCode: "CN", qualifier: "中国" },
  pek: { displayName: "北京", englishPlace: "Beijing", countryCode: "CN", qualifier: "中国" },
  sh: { displayName: "上海", englishPlace: "Shanghai", countryCode: "CN", qualifier: "中国" },
  sha: { displayName: "上海", englishPlace: "Shanghai", countryCode: "CN", qualifier: "中国" },
  gz: { displayName: "广州", englishPlace: "Guangzhou", countryCode: "CN", qualifier: "中国" },
  can: { displayName: "广州", englishPlace: "Guangzhou", countryCode: "CN", qualifier: "中国" },
  sz: { displayName: "深圳", englishPlace: "Shenzhen", countryCode: "CN", qualifier: "中国" },
  szx: { displayName: "深圳", englishPlace: "Shenzhen", countryCode: "CN", qualifier: "中国" },
  cd: { displayName: "成都", englishPlace: "Chengdu", countryCode: "CN", qualifier: "中国" },
  ctu: { displayName: "成都", englishPlace: "Chengdu", countryCode: "CN", qualifier: "中国" },
  hz: { displayName: "杭州", englishPlace: "Hangzhou", countryCode: "CN", qualifier: "中国" },
  hgh: { displayName: "杭州", englishPlace: "Hangzhou", countryCode: "CN", qualifier: "中国" },
  nj: { displayName: "南京", englishPlace: "Nanjing", countryCode: "CN", qualifier: "中国" },
  nkg: { displayName: "南京", englishPlace: "Nanjing", countryCode: "CN", qualifier: "中国" },
  wh: { displayName: "武汉", englishPlace: "Wuhan", countryCode: "CN", qualifier: "中国" },
  wuh: { displayName: "武汉", englishPlace: "Wuhan", countryCode: "CN", qualifier: "中国" },
  xa: { displayName: "西安", englishPlace: "Xi'an", countryCode: "CN", qualifier: "中国" },
  xiy: { displayName: "西安", englishPlace: "Xi'an", countryCode: "CN", qualifier: "中国" },
  cq: { displayName: "重庆", englishPlace: "Chongqing", countryCode: "CN", qualifier: "中国" },
  ckg: { displayName: "重庆", englishPlace: "Chongqing", countryCode: "CN", qualifier: "中国" },
  tj: { displayName: "天津", englishPlace: "Tianjin", countryCode: "CN", qualifier: "中国" },
  tsn: { displayName: "天津", englishPlace: "Tianjin", countryCode: "CN", qualifier: "中国" },
  cs: { displayName: "长沙", englishPlace: "Changsha", countryCode: "CN", qualifier: "中国" },
  csx: { displayName: "长沙", englishPlace: "Changsha", countryCode: "CN", qualifier: "中国" },
  xm: { displayName: "厦门", englishPlace: "Xiamen", countryCode: "CN", qualifier: "中国" },
  xmn: { displayName: "厦门", englishPlace: "Xiamen", countryCode: "CN", qualifier: "中国" },
  fz: { displayName: "福州", englishPlace: "Fuzhou", countryCode: "CN", qualifier: "中国" },
  foc: { displayName: "福州", englishPlace: "Fuzhou", countryCode: "CN", qualifier: "中国" }
}));

const Overseas_Exonym_Map = new Map(Object.entries({
  仁川: { displayName: "仁川", englishPlace: "Incheon", countryCode: "KR" },
  仁川广域市: { displayName: "仁川", englishPlace: "Incheon", countryCode: "KR" },
  首尔: { displayName: "首尔", englishPlace: "Seoul", countryCode: "KR" },
  首尔特别市: { displayName: "首尔", englishPlace: "Seoul", countryCode: "KR" },
  汉城: { displayName: "首尔", englishPlace: "Seoul", countryCode: "KR" },
  釜山: { displayName: "釜山", englishPlace: "Busan", countryCode: "KR" },
  釜山广域市: { displayName: "釜山", englishPlace: "Busan", countryCode: "KR" },
  济州: { displayName: "济州", englishPlace: "Jeju", countryCode: "KR" },
  济州市: { displayName: "济州", englishPlace: "Jeju", countryCode: "KR" },
  大邱: { displayName: "大邱", englishPlace: "Daegu", countryCode: "KR" },
  大田: { displayName: "大田", englishPlace: "Daejeon", countryCode: "KR" },
  光州: { displayName: "光州", englishPlace: "Gwangju", countryCode: "KR" },
  水原: { displayName: "水原", englishPlace: "Suwon", countryCode: "KR" },
  蔚山: { displayName: "蔚山", englishPlace: "Ulsan", countryCode: "KR" },
  春川: { displayName: "春川", englishPlace: "Chuncheon", countryCode: "KR" },
  庆州: { displayName: "庆州", englishPlace: "Gyeongju", countryCode: "KR" },
  清州: { displayName: "清州", englishPlace: "Cheongju", countryCode: "KR" },
  江陵: { displayName: "江陵", englishPlace: "Gangneung", countryCode: "KR" },
  横滨: { displayName: "横滨", englishPlace: "Yokohama", countryCode: "JP" },
  神户: { displayName: "神户", englishPlace: "Kobe", countryCode: "JP" },
  仙台: { displayName: "仙台", englishPlace: "Sendai", countryCode: "JP" },
  广岛: { displayName: "广岛", englishPlace: "Hiroshima", countryCode: "JP" },
  长崎: { displayName: "长崎", englishPlace: "Nagasaki", countryCode: "JP" },
  那霸: { displayName: "那霸", englishPlace: "Naha", countryCode: "JP" },
  普吉: { displayName: "普吉", englishPlace: "Phuket", countryCode: "TH" },
  普吉岛: { displayName: "普吉", englishPlace: "Phuket", countryCode: "TH" },
  清迈: { displayName: "清迈", englishPlace: "Chiang Mai", countryCode: "TH" },
  芭提雅: { displayName: "芭提雅", englishPlace: "Pattaya", countryCode: "TH" },
  槟城: { displayName: "槟城", englishPlace: "George Town", countryCode: "MY" },
  新山: { displayName: "新山", englishPlace: "Johor Bahru", countryCode: "MY" },
  胡志明: { displayName: "胡志明市", englishPlace: "Ho Chi Minh City", countryCode: "VN" },
  胡志明市: { displayName: "胡志明市", englishPlace: "Ho Chi Minh City", countryCode: "VN" },
  河内: { displayName: "河内", englishPlace: "Hanoi", countryCode: "VN" },
  岘港: { displayName: "岘港", englishPlace: "Da Nang", countryCode: "VN" },
  芽庄: { displayName: "芽庄", englishPlace: "Nha Trang", countryCode: "VN" },
  巴厘岛: { displayName: "巴厘岛", englishPlace: "Denpasar", countryCode: "ID" }
}));

const Foreign_Cn_City_Seed = [
  "马尼拉", "宿务", "雅加达", "泗水", "吉隆坡", "曼谷", "金边", "万象", "仰光", "科伦坡",
  "加德满都", "达卡", "孟买", "新德里", "德里", "班加罗尔", "加尔各答", "卡拉奇", "开罗", "德黑兰",
  "迪拜", "多哈", "利雅得", "特拉维夫", "伊斯坦布尔", "莫斯科", "圣彼得堡", "基辅", "华沙",
  "布拉格", "布达佩斯", "维也纳", "柏林", "慕尼黑", "汉堡", "法兰克福", "巴黎", "马赛",
  "伦敦", "曼彻斯特", "爱丁堡", "都柏林", "阿姆斯特丹", "布鲁塞尔", "苏黎世", "日内瓦",
  "马德里", "巴塞罗那", "里斯本", "罗马", "米兰", "威尼斯", "雅典", "斯德哥尔摩", "奥斯陆",
  "哥本哈根", "赫尔辛基", "东京", "东京都", "大阪", "大阪府", "京都", "名古屋", "福冈", "札幌",
  "纽约", "华盛顿", "波士顿", "芝加哥", "西雅图", "洛杉矶", "旧金山", "拉斯维加斯", "迈阿密",
  "休斯顿", "达拉斯", "丹佛", "亚特兰大", "费城", "底特律", "檀香山", "温哥华", "多伦多", "渥太华",
  "蒙特利尔", "卡尔加里", "埃德蒙顿", "悉尼", "墨尔本", "布里斯班", "珀斯", "阿德莱德", "奥克兰",
  "惠灵顿", "墨西哥城", "圣保罗", "里约热内卢", "布宜诺斯艾利斯", "圣地亚哥", "利马", "波哥大"
];

const Foreign_City_Name_Set = new Set();
const Cn_English_Place_Set = new Set();
const Foreign_English_Place_Set = new Set();

for (const city of Foreign_Cn_City_Seed) {
  Foreign_City_Name_Set.add(city);
  Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(city));
}

for (const entry of City_Abbrev_Map.values()) {
  if (Cn_Domain_Code_Set.has(entry.countryCode)) {
    Cn_English_Place_Set.add(entry.englishPlace.toLowerCase());
    continue;
  }
  Foreign_City_Name_Set.add(entry.displayName);
  Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(entry.displayName));
  Foreign_English_Place_Set.add(entry.englishPlace.toLowerCase());
}

for (const entry of Overseas_Exonym_Map.values()) {
  Foreign_City_Name_Set.add(entry.displayName);
  Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(entry.displayName));
  Foreign_English_Place_Set.add(entry.englishPlace.toLowerCase());
}

for (const region of Foreign_Region_Seed) {
  for (const city of region.examples) {
    Foreign_City_Name_Set.add(city);
    Foreign_City_Name_Set.add(Strip_Cn_Admin_Tail(city));
  }
}

const Non_Settlement_Code_Set = new Set([
  "ADM1", "ADM1H", "ADM2", "ADM2H", "ADM3", "ADM3H", "ADM4", "ADM4H", "ADM5", "ADMD",
  "ISLF", "ISL", "ISLS", "PRK", "AIRF", "AIRH", "AIRP", "MT", "MTS", "HLL", "HLLS",
  "RGN", "AREA", "SEA", "LK", "STM", "CONT", "PCLI", "PCLD", "PCLF", "PCLIX", "PCLS"
]);

function Normalize_Space(text) {
  return String(text ?? "").trim().replace(/\s+/g, " ");
}

function Strip_Cn_Admin_Tail(text) {
  return String(text ?? "").replace(/(?:特别行政区|自治区|省|市)$/, "").trim();
}

export function Resolve_Country_Spec(text = "") {
  const normalized = Normalize_Space(text).toLowerCase();
  if (!normalized) return null;
  return Country_By_Alias_Map.get(normalized) ?? Country_By_Code_Map.get(normalized.toUpperCase()) ?? null;
}

function Resolve_Place_Region(classified = {}) {
  const place = Normalize_Space(classified?.place || "");
  if (!place) return "";
  const spec = Resolve_Country_Spec(place);
  if (spec) return Cn_Domain_Code_Set.has(spec.code) ? "cn" : "global";
  const name = Strip_Cn_Admin_Tail(place);
  if (Foreign_City_Name_Set.has(name)) return "global";
  const englishKey = place.toLowerCase();
  if (Cn_English_Place_Set.has(englishKey)) return "cn";
  if (Foreign_English_Place_Set.has(englishKey)) return "global";
  if (/^[\u4e00-\u9fa5]{2,}$/.test(name)) return "cn";
  return "";
}

export function Resolve_Query_Region(classified = {}, candidate = null) {
  const code = String(classified?.countryCode || "").trim().toUpperCase();
  if (code) return Cn_Domain_Code_Set.has(code) ? "cn" : "global";
  const spec = Resolve_Country_Spec(classified?.qualifier || "");
  if (spec) return Cn_Domain_Code_Set.has(spec.code) ? "cn" : "global";
  const candidateCode = String(candidate?.countryCode ?? candidate?.country_code ?? "").trim().toUpperCase();
  if (candidateCode) return Cn_Domain_Code_Set.has(candidateCode) ? "cn" : "global";
  const candidateSpec = Resolve_Country_Spec(candidate?.country || "");
  if (candidateSpec) return Cn_Domain_Code_Set.has(candidateSpec.code) ? "cn" : "global";
  return Resolve_Place_Region(classified);
}

export function Strip_Country_Prefix(raw = "") {
  const text = Normalize_Space(raw);
  if (!text) return null;
  for (const { alias, spec } of Country_Prefix_List) {
    const isAscii = /^[a-z0-9\s]+$/i.test(alias);
    if (isAscii) {
      const lower = text.toLowerCase();
      if (!lower.startsWith(alias.toLowerCase())) continue;
      const tail = text.slice(alias.length);
      if (!tail || !/^[\s,，、·・]+/.test(tail)) continue;
      const rest = tail.replace(/^[\s,，、·・]+/, "").trim();
      if (rest) return { spec, qualifier: alias, rest };
      continue;
    }
    if (!text.startsWith(alias)) continue;
    const rest = text.slice(alias.length).replace(/^[\s,，、·・的]+/, "").trim();
    if (rest) return { spec, qualifier: alias, rest };
  }
  return null;
}

export function Match_Blocked_Region(rawInput = "") {
  const raw = typeof rawInput === "object" && rawInput !== null ? rawInput.place || rawInput.query : rawInput;
  const text = Normalize_Space(raw);
  if (!text) return null;
  const direct = Blocked_Region_Map.get(text.toLowerCase());
  if (direct) return direct;
  const prefixed = Strip_Country_Prefix(text);
  if (!prefixed) return null;
  const nested = Blocked_Region_Map.get(prefixed.rest.toLowerCase());
  if (!nested) return null;
  if (nested.countryCode && prefixed.spec.code && nested.countryCode !== prefixed.spec.code) return null;
  return nested;
}

export function Format_Region_Blocked_Copy(region = {}) {
  const name = String(region.name || "该地区").trim();
  const kindLabel = String(region.kindLabel || "省级行政区").trim();
  const examples = Array.isArray(region.examples) ? region.examples.filter(Boolean).slice(0, 2) : [];
  const sampleText = examples.length ? `，例如 ${examples.map((city) => `#${city}天气`).join(" 或 ")}` : "";
  return `「${name}」是${kindLabel}，不能直接查整片区域天气；发具体城市名就行${sampleText}。`;
}

export function Resolve_Region_Capital(region = {}) {
  const examples = Array.isArray(region.examples) ? region.examples.filter(Boolean) : [];
  return Normalize_Space(region.capital || examples[0] || "");
}

export function Resolve_Place_Alias(raw = "", countryCode = "") {
  const text = Normalize_Space(raw);
  if (!text) return null;
  const lower = text.toLowerCase();
  const abbrev = City_Abbrev_Map.get(lower);
  if (abbrev && (!countryCode || abbrev.countryCode === countryCode)) {
    return abbrev;
  }
  const exonym = Overseas_Exonym_Map.get(text);
  if (exonym && (!countryCode || exonym.countryCode === countryCode)) {
    return exonym;
  }
  return null;
}

export function Parse_Place_Query(rawInput = "") {
  if (rawInput && typeof rawInput === "object") {
    const rawPlace = Normalize_Space(rawInput.place ?? rawInput.query ?? "");
    const countrySpec = rawInput.countryCode ? Country_By_Code_Map.get(String(rawInput.countryCode).toUpperCase()) ?? null : Resolve_Country_Spec(rawInput.qualifier);
    const alias = Resolve_Place_Alias(rawPlace, countrySpec?.code || "");
    return {
      raw: Normalize_Space(rawInput.query ?? rawPlace),
      place: rawPlace,
      englishPlace: Normalize_Space(rawInput.englishPlace || alias?.englishPlace || ""),
      displayName: Normalize_Space(rawInput.displayName || alias?.displayName || ""),
      qualifier: Normalize_Space(rawInput.qualifier || alias?.qualifier || countrySpec?.zhName || ""),
      countryCode: String(rawInput.countryCode || alias?.countryCode || countrySpec?.code || "").toUpperCase(),
      adminTokens: Array.isArray(rawInput.adminTokens) ? rawInput.adminTokens : []
    };
  }
  const text = Normalize_Space(rawInput);
  if (!text) {
    return { raw: "", place: "", englishPlace: "", displayName: "", qualifier: "", countryCode: "", adminTokens: [] };
  }
  const prefixed = Strip_Country_Prefix(text);
  if (prefixed) {
    if (prefixed.spec.code === "CN") {
      for (const { prefix, entry } of Cn_Province_Prefix_List) {
        if (!prefixed.rest.startsWith(prefix) || prefixed.rest === prefix) continue;
        const innerRest = prefixed.rest.slice(prefix.length).replace(/^[\s,，、·・的]+/, "").trim();
        if (innerRest.length >= 2) {
          return {
            raw: text,
            place: innerRest,
            englishPlace: "",
            displayName: "",
            qualifier: prefixed.spec.zhName,
            countryCode: "CN",
            adminTokens: [Strip_Cn_Admin_Tail(entry.name)]
          };
        }
      }
    }
    const restAlias = Resolve_Place_Alias(prefixed.rest, prefixed.spec.code);
    return {
      raw: text,
      place: prefixed.rest,
      englishPlace: restAlias?.englishPlace || "",
      displayName: restAlias?.displayName || "",
      qualifier: prefixed.spec.zhName,
      countryCode: prefixed.spec.code,
      adminTokens: []
    };
  }
  const directAlias = Resolve_Place_Alias(text);
  if (directAlias) {
    const useDirectAlias = Boolean(City_Abbrev_Map.get(text.toLowerCase())) || text === "首尔" || text === "首尔特别市" || text === "汉城";
    if (useDirectAlias) {
      const countrySpec = Country_By_Code_Map.get(directAlias.countryCode);
      return {
        raw: text,
        place: directAlias.displayName || text,
        englishPlace: directAlias.englishPlace || "",
        displayName: directAlias.displayName || "",
        qualifier: directAlias.qualifier || countrySpec?.zhName || "",
        countryCode: directAlias.countryCode || "",
        adminTokens: []
      };
    }
  }
  for (const { prefix, entry } of Cn_Province_Prefix_List) {
    if (!text.startsWith(prefix) || text === prefix) continue;
    const rest = text.slice(prefix.length).replace(/^[\s,，、·・的]+/, "").trim();
    if (rest.length >= 2) {
      return {
        raw: text,
        place: rest,
        englishPlace: "",
        displayName: "",
        qualifier: entry.name,
        countryCode: "CN",
        adminTokens: [Strip_Cn_Admin_Tail(entry.name)]
      };
    }
  }
  return { raw: text, place: text, englishPlace: "", displayName: "", qualifier: "", countryCode: "", adminTokens: [] };
}

export function isValidGeoFeature(candidate = {}) {
  const code = String(candidate.featureCode ?? candidate.feature_code ?? "").trim().toUpperCase();
  if (!code) return true;
  if (code.startsWith("PPL") || code === "STLMT") return true;
  return !Non_Settlement_Code_Set.has(code);
}

export function isCountryMatch(candidate = {}, countryCode = "", qualifier = "") {
  const code = String(countryCode || "").trim().toUpperCase();
  const candCode = String(candidate.countryCode ?? candidate.country_code ?? "").trim().toUpperCase();
  if (code && candCode) return candCode === code;
  const spec = code ? Country_By_Code_Map.get(code) : Resolve_Country_Spec(qualifier);
  const haystack = [candidate.country, candidate.admin1, candidate.admin2, candidate.admin3, candidate.label]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (!haystack) return false;
  if (spec) return spec.aliases.some((alias) => haystack.includes(alias.toLowerCase()));
  const q = Normalize_Space(qualifier).toLowerCase();
  return q ? haystack.includes(q) : true;
}

export function isLabelCountryMatch(label = "", countryCode = "", qualifier = "") {
  const text = String(label || "").toLowerCase();
  if (!text) return false;
  const code = String(countryCode || "").trim().toUpperCase();
  const spec = code ? Country_By_Code_Map.get(code) : Resolve_Country_Spec(qualifier);
  if (spec) {
    if (spec.aliases.some((alias) => alias.length >= 2 && text.includes(alias.toLowerCase()))) return true;
    const conflictSpecs = Country_Spec_List.filter((item) => item.code !== spec.code);
    for (const other of conflictSpecs) {
      if (other.aliases.some((alias) => !/^[a-z]{2}$/i.test(alias) && alias.length >= 2 && text.includes(alias.toLowerCase()))) {
        return false;
      }
    }
    return false;
  }
  const q = Normalize_Space(qualifier).toLowerCase();
  return q ? text.includes(q) : true;
}

export default {
  Cn_Domain_Code_Set,
  Resolve_Country_Spec,
  Resolve_Query_Region,
  Strip_Country_Prefix,
  Match_Blocked_Region,
  Format_Region_Blocked_Copy,
  Resolve_Region_Capital,
  Resolve_Place_Alias,
  Parse_Place_Query,
  isValidGeoFeature,
  isCountryMatch,
  isLabelCountryMatch
};
