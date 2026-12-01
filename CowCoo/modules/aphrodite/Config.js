const Seal_Key_Bytes = Buffer.from("CwAph-9xK2m#v7Q!", "utf8");

export function Reveal_Token(cipherText) {
  if (!cipherText) return "";
  const raw = Buffer.from(String(cipherText), "base64");
  const out = Buffer.allocUnsafe(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw[i] ^ Seal_Key_Bytes[i % Seal_Key_Bytes.length] ^ ((i * 7 + 19) & 0xff);
  }
  return out.toString("utf8");
}

export function Reveal_List(cipherList = []) {
  return cipherList.map((item) => Reveal_Token(item));
}

export function Escape_Reg(text) {
  return String(text || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const Sealed_Site = {
  id: "MQQNPS5hbUZp",
  nameCn: "t+XRveGi4ZGQ",
  nameCnAlt: "t+XRveGi4ZGQh4nS",
  nameEn: "HAIWPQRucFlz",
  baseUrl: "OBkUKDQhKxN3F0NtfTZSOKOIpI2EpfejnQ==",
  domains: [
    "OBkUKDQhKxNsD0ImcixQOLPTs4ea",
    "OBkUKDQhKxN3F0NtfTZSOKOIpI2EpfejnQ==",
    "OBkUKDQhKxN4GBoofzBQc6KUtA==",
    "OBkUKDQhKxNsD0ImcixQOLPTvo2D",
    "OBkUKDQhKxN3F0NtfTZSOKOIpI2EpfqphA=="
  ],
  publisherUrl: "OBkUKDQhKxN3F0NtKGAdZPnE6MaV7ue43w==",
  publisherPrefixes: [
    "C4ro6aK9vdmt8Gk=",
    "s+3wv8+q4Zq5hZnT8tm1",
    "CyEPLiJYcUhlE2k=",
    "s+3wFChtYX91FFEw8tm1"
  ]
};

const Sealed_Paths = {
  placeholderFragment: "fx4UOTNyZxN6BFFsZTBJOu6auY4=",
  loadingFragment: "fx4UOTNyZxNpDVUkdCoLEa+ctIGZ7A==",
  eligibilityEndpoint: "fwwQMWh/a0tuDFsidXZBMamauYqe5/24iQ==",
  articleSegment: "fwwSLC54aFkv",
  pageSegment: "fx0BPyI0",
  categorySegment: "fxkZKCI0",
  tagSegment: "fxkBP2g=",
  loginSegment: "fwwVLC80aFNnCVo=",
  searchMarker: "bx5d",
  listingPaths: ["fx4PKjM0all3Tw==", "fx4PKjM0bFN0Tw=="],
  aiCategory: "ESSH5sn+oY8="
};

const Sealed_Vocabulary = {
  titleKeywords: ["ESRAFjJ/YU8=", "ESRACChpag==", "ESRAHyJ1YU5hFFEn"],
  protagonistKeywords: [],
  tagKeywords: ["ESQ="]
};

export const Aphrodite_Site_Config = {
  type: "photo",
  get blockedTitleKeywords() {
    return Reveal_List(Sealed_Vocabulary.titleKeywords);
  },
  get blockedProtagonists() {
    return Reveal_List(Sealed_Vocabulary.protagonistKeywords);
  },
  get blockedTags() {
    return Reveal_List(Sealed_Vocabulary.tagKeywords);
  },
  get placeholderFragment() {
    return Reveal_Token(Sealed_Paths.placeholderFragment);
  },
  get loadingFragment() {
    return Reveal_Token(Sealed_Paths.loadingFragment);
  },
  get eligibilityEndpoint() {
    return Reveal_Token(Sealed_Paths.eligibilityEndpoint);
  },
  get articleSegment() {
    return Reveal_Token(Sealed_Paths.articleSegment);
  },
  get pageSegment() {
    return Reveal_Token(Sealed_Paths.pageSegment);
  },
  get categorySegment() {
    return Reveal_Token(Sealed_Paths.categorySegment);
  },
  get tagSegment() {
    return Reveal_Token(Sealed_Paths.tagSegment);
  },
  get loginSegment() {
    return Reveal_Token(Sealed_Paths.loginSegment);
  },
  get searchMarker() {
    return Reveal_Token(Sealed_Paths.searchMarker);
  },
  get blockedCategories() {
    return [Reveal_Token(Sealed_Paths.aiCategory)];
  },
  get randomListingPaths() {
    return Reveal_List(Sealed_Paths.listingPaths);
  },
  get id() {
    return Reveal_Token(Sealed_Site.id);
  },
  get nameCn() {
    return Reveal_Token(Sealed_Site.nameCn);
  },
  get nameEn() {
    return Reveal_Token(Sealed_Site.nameEn);
  },
  get baseUrl() {
    return Reveal_Token(Sealed_Site.baseUrl);
  },
  get domains() {
    return Reveal_List(Sealed_Site.domains);
  },
  get publisherUrl() {
    return Reveal_Token(Sealed_Site.publisherUrl);
  },
  get publisherPrefixes() {
    return Reveal_List(Sealed_Site.publisherPrefixes);
  },
  get titleSuffixPatterns() {
    const names = [
      Reveal_Token(Sealed_Site.nameCn),
      Reveal_Token(Sealed_Site.nameCnAlt),
      Reveal_Token(Sealed_Site.id),
      Reveal_Token(Sealed_Site.nameEn)
    ].map(Escape_Reg);
    return [`\\s*[|\\-]\\s*(${names.join("|")})\\s*$`];
  }
};

export const Aphrodite_Limits = {
  Max_Gallery_Pages: 30,
  Max_Search_Results: 30,
  Min_Keyword_Len: 2,
  Max_Tag_Len: 30,
  Max_Meta_Keyword_Len: 50,
  Domain_Pool_TTL_Ms: 24 * 60 * 60 * 1000,
  Domain_Refresh_Cooldown_Ms: 15 * 60 * 1000,
  Forced_Refresh_Min_Gap_Ms: 30 * 1000,
  Domain_Cooldown_Base_Ms: 5 * 60 * 1000,
  Domain_Cooldown_Max_Ms: 40 * 60 * 1000,
  Domain_Ewma_Alpha: 0.3,
  Domain_Latency_Ref_Ms: 2000,
  Domain_Load_Ref: 4,
  Domain_Load_Weight: 0.6,
  Domain_Score_Jitter: 0.05,
  Http_Page_Delay_Min_Ms: 200,
  Http_Page_Delay_Max_Ms: 400,
  Browser_Page_Delay_Min_Ms: 800,
  Browser_Page_Delay_Max_Ms: 1500,
  Eligibility_Poll_Timeout_Ms: 20000,
  Eligibility_Poll_Step_Ms: 300,
  Request_Timeout_Ms: 15000,
  Max_Html_Bytes: 4 * 1024 * 1024,
  Default_Page_Size: 12,
  Max_Random_Candidates: 30,
  Max_Random_Pick_Attempts: 6,
  Random_Listing_Max_Page: 3
};

export function Resolve_Aphrodite_Config(mbtConfig = {}) {
  const custom = mbtConfig?.Aphrodite || {};
  const extraDomains = Array.isArray(custom.domains) ? custom.domains.filter((item) => typeof item === "string" && item.trim()) : [];
  const defaultDomains = Aphrodite_Site_Config.domains;
  const mergedDomains = Array.from(new Set([...extraDomains, ...defaultDomains]));
  return {
    id: Aphrodite_Site_Config.id,
    nameCn: Aphrodite_Site_Config.nameCn,
    nameEn: Aphrodite_Site_Config.nameEn,
    type: Aphrodite_Site_Config.type,
    placeholderFragment: Aphrodite_Site_Config.placeholderFragment,
    loadingFragment: Aphrodite_Site_Config.loadingFragment,
    eligibilityEndpoint: Aphrodite_Site_Config.eligibilityEndpoint,
    articleSegment: Aphrodite_Site_Config.articleSegment,
    pageSegment: Aphrodite_Site_Config.pageSegment,
    categorySegment: Aphrodite_Site_Config.categorySegment,
    tagSegment: Aphrodite_Site_Config.tagSegment,
    loginSegment: Aphrodite_Site_Config.loginSegment,
    searchMarker: Aphrodite_Site_Config.searchMarker,
    publisherPrefixes: Aphrodite_Site_Config.publisherPrefixes,
    titleSuffixPatterns: Aphrodite_Site_Config.titleSuffixPatterns,
    blockedTitleKeywords: [...Aphrodite_Site_Config.blockedTitleKeywords, ...(Array.isArray(custom.blockedTitleKeywords) ? custom.blockedTitleKeywords : [])],
    blockedCategories: [...Aphrodite_Site_Config.blockedCategories, ...(Array.isArray(custom.blockedCategories) ? custom.blockedCategories : [])],
    blockedProtagonists: [...Aphrodite_Site_Config.blockedProtagonists, ...(Array.isArray(custom.blockedProtagonists) ? custom.blockedProtagonists : [])],
    blockedTags: [...Aphrodite_Site_Config.blockedTags, ...(Array.isArray(custom.blockedTags) ? custom.blockedTags : [])],
    randomListingPaths: Array.from(
      new Set([
        ...(Array.isArray(custom.randomListingPaths) ? custom.randomListingPaths.filter((item) => typeof item === "string" && item.trim()) : []),
        ...Aphrodite_Site_Config.randomListingPaths
      ])
    ),
    ...Aphrodite_Limits,
    domains: mergedDomains,
    publisherUrl: typeof custom.publisherUrl === "string" && custom.publisherUrl.trim() ? custom.publisherUrl.trim() : Aphrodite_Site_Config.publisherUrl,
    baseUrl: typeof custom.baseUrl === "string" && custom.baseUrl.trim() ? custom.baseUrl.trim() : Aphrodite_Site_Config.baseUrl,
    maxGalleryPages: Math.max(1, Math.min(Aphrodite_Limits.Max_Gallery_Pages, Number(custom.maxGalleryPages) || Aphrodite_Limits.Max_Gallery_Pages)),
    defaultPageSize: Math.max(6, Math.min(36, Number(custom.defaultPageSize) || Aphrodite_Limits.Default_Page_Size)),
    allowBrowserFallback: custom.allowBrowserFallback !== false,
    allowArchiveResolve: custom.allowArchiveResolve === true,
    userBlockRules: Array.isArray(custom.userBlockRules) ? custom.userBlockRules : []
  };
}
