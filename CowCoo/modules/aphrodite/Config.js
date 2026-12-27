import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";

export function Escape_Reg(text) {
  return String(text || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const Sealed_Site = {
  id: ["ErUuMHSf", "1JcFRYo"],
  nameCn: ["Gb53sSbe", "Jk_-TUs"],
  nameCnAlt: ["IIdZh68MRD", "HuXcWY7xM"],
  nameEn: ["J4CWnmwj", "4n4MZw0"],
  baseUrl: ["Lom1_I80RmY8", "pMyQC9D4aZ_g", "ocxc30WDveMt"],
  domains: [
    ["NZLVl9wMJft", "gREkvrL0v4l", "E_BEZiUos"],
    ["PJuCEBMddaLZ", "xr_UQ8rNQaaV", "hzutTWjhNk2k"],
    ["Q-SVQPUsXk", "56BTIyPCs1", "b5RI-EKA"],
    ["Su1xpOn75bY", "4Xy4Oaoqrj4", "HZULBLSS0"],
    ["UfY1e845PGB3", "8nGl0xeuyVxy", "wMrUtwESqUP-"],
    ["XfrbUq2jpR", "6NzQPwPCRJ", "guNxpI9n"],
  ],
  publisherUrl: ["WP9PeOAuKoPQ", "it2yIM5oZQIZ", "9fBe_9tIDvjL"],
  publisherPrefixes: [
    ["X_iiQ1JG_", "KiwFOWsRg"],
    ["ZsFhXPpH", "NxZzhmc7", "ETar1Q0"],
    ["bcqmT_e6u", "ndYj4gO8g"],
    ["dNPTDS4z", "iortTpHb", "LdCvI-I"]
  ]
};

const Sealed_Paths = {
  placeholderFragment: ["e9xzJ_JrHL", "9UHjim2nVe", "-UcMeDW5Gg"],
  loadingFragment: ["giXfC_yFIen", "4hCloanPDBV", "35EtSqmQ1J"],
  eligibilityEndpoint: ["iS4JdmVUKnbj", "lkdo4bC14It3", "u7J2s5I8lvWw"],
  articleSegment: ["kDd6RJJB", "llk_emM"],
  pageSegment: ["lzCmSX", "C4Gl0"],
  categorySegment: ["njlL6m", "8fdEY"],
  tagSegment: ["pQIfd", "kRN_Q"],
  loginSegment: ["rAvIUQcN8", "EflL95WUg"],
  searchMarker: ["sxQ0", "YaI"],
  listingPaths: [
    ["uh2T7J2R", "05xA-ExL"],
    ["wWaQMlNn", "O0NUFT43"]
  ],
  aiCategory: ["yG8UkYj", "8bIThxw"]
};

const Sealed_Vocabulary = {
  titleKeywords: [
    ["z2hm-Eh", "ymcWSfg"],
    ["Xfq5d0_W","ZKJ42jlu","m6MVc8s"],
    ["1nH3NB", "wMYn4W"],
    ["3Xq_KHh-XD", "Jrxxq5JPc"],
    ["Xfr_4B", "V1Mmk"],
    ["Xfo_gm", "UVMug"],
    ["Xfo_8G", "UVsWU"],
    ["Xfpu8H", "XxsWU"],
    ["Xfod8B", "WSsWU"],
    ["Xfr2i", "jPhZw"],
    ["Xfqq3SGS", "dIRK5O4"],
    ["XfqM6H", "XRcmA"],
    ["Xfod6h", "WSsfA"],
    ["Xfos0H", "Wwcew"],
    ["XfpT3Tdy", "R4S41vY"],
    ["Xfo_0G", "VQcew"],
    ["Xfrc0G", "0wcew"],
    ["Xfof6m", "01sfA"],
    ["Xfqs-B", "2R8XM"],
    ["XfpNhG", "Vzcn0"]
  ],
  protagonistKeywords: [],
  tagKeywords: [
    ["5EP", "1ig"],
    ["Xfq5d0_W", "ZKJ42jlu", "m6MVc8s"],
    ["Xfr_4B", "V1Mmk"],
    ["Xfo_gm", "UVMug"],
    ["Xfo_8G", "UVsWU"],
    ["Xfpu8H", "XxsWU"],
    ["Xfod8B", "WSsWU"],
    ["Xfr2i", "jPhZw"],
    ["Xfqq3SGS", "dIRK5O4"],
    ["XfqM6H", "XRcmA"],
    ["Xfod6h", "WSsfA"],
    ["Xfos0H", "Wwcew"],
    ["Xfo", "ZDw"],
    ["Xfod7B", "WSMXI"],
    ["XfpT3Tdy", "R4S41vY"],
    ["Xfo_0G", "VQcew"],
    ["Xfrc0G", "0wcew"],
    ["Xfof6m", "01sfA"],
    ["Xfo_tH", "URcnA"],
    ["Xfqs-B", "2R8XM"],
    ["XfpNhG", "Vzcn0"]
  ]
};

export const Aphrodite_Site_Config = {
  type: "photo",
  get blockedTitleKeywords() {
    return Unseal_List(Sealed_Vocabulary.titleKeywords);
  },
  get blockedProtagonists() {
    return Unseal_List(Sealed_Vocabulary.protagonistKeywords);
  },
  get blockedTags() {
    return Unseal_List(Sealed_Vocabulary.tagKeywords);
  },
  get placeholderFragment() {
    return Unseal_Text(Sealed_Paths.placeholderFragment);
  },
  get loadingFragment() {
    return Unseal_Text(Sealed_Paths.loadingFragment);
  },
  get eligibilityEndpoint() {
    return Unseal_Text(Sealed_Paths.eligibilityEndpoint);
  },
  get articleSegment() {
    return Unseal_Text(Sealed_Paths.articleSegment);
  },
  get pageSegment() {
    return Unseal_Text(Sealed_Paths.pageSegment);
  },
  get categorySegment() {
    return Unseal_Text(Sealed_Paths.categorySegment);
  },
  get tagSegment() {
    return Unseal_Text(Sealed_Paths.tagSegment);
  },
  get loginSegment() {
    return Unseal_Text(Sealed_Paths.loginSegment);
  },
  get searchMarker() {
    return Unseal_Text(Sealed_Paths.searchMarker);
  },
  get blockedCategories() {
    return [Unseal_Text(Sealed_Paths.aiCategory)];
  },
  get randomListingPaths() {
    return Unseal_List(Sealed_Paths.listingPaths);
  },
  get id() {
    return Unseal_Text(Sealed_Site.id);
  },
  get nameCn() {
    return Unseal_Text(Sealed_Site.nameCn);
  },
  get nameEn() {
    return Unseal_Text(Sealed_Site.nameEn);
  },
  get baseUrl() {
    return Unseal_Text(Sealed_Site.baseUrl);
  },
  get domains() {
    return Unseal_List(Sealed_Site.domains);
  },
  get publisherUrl() {
    return Unseal_Text(Sealed_Site.publisherUrl);
  },
  get publisherPrefixes() {
    return Unseal_List(Sealed_Site.publisherPrefixes);
  },
  get titleSuffixPatterns() {
    const names = [
      Unseal_Text(Sealed_Site.nameCn),
      Unseal_Text(Sealed_Site.nameCnAlt),
      Unseal_Text(Sealed_Site.id),
      Unseal_Text(Sealed_Site.nameEn)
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
  HTTP_Page_Delay_Min_Ms: 200,
  HTTP_Page_Delay_Max_Ms: 400,
  HTTP_Page_Concurrency: 3,
  Hydrate_Concurrency: 6,
  Browser_Page_Delay_Min_Ms: 800,
  Browser_Page_Delay_Max_Ms: 1500,
  Eligibility_Poll_Timeout_Ms: 20000,
  Eligibility_Poll_Step_Ms: 300,
  Request_Timeout_Ms: 15000,
  Domain_Probe_Timeout_Ms: 2500,
  Domain_Probe_Connect_Timeout_Ms: 2000,
  Domain_Probe_Max_Bytes: 256 * 1024,
  Image_Timeout_Ms: 15000,
  Image_Connect_Timeout_Ms: 3000,
  Max_Html_Bytes: 4 * 1024 * 1024,
  Default_Page_Size: 12,
  Max_Random_Candidates: 16,
  Max_Random_Pick_Attempts: 10,
  Random_Listing_Max_Page: 50,
  Random_Recent_Keep: 100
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
    randomListingPath:
      typeof custom.randomListingPath === "string" && custom.randomListingPath.trim()
        ? custom.randomListingPath.trim()
        : Aphrodite_Site_Config.randomListingPaths[0],
    ...Aphrodite_Limits,
    domains: mergedDomains,
    publisherUrl: typeof custom.publisherUrl === "string" && custom.publisherUrl.trim() ? custom.publisherUrl.trim() : Aphrodite_Site_Config.publisherUrl,
    baseUrl: typeof custom.baseUrl === "string" && custom.baseUrl.trim() ? custom.baseUrl.trim() : Aphrodite_Site_Config.baseUrl,
    maxGalleryPages: Math.max(1, Math.min(Aphrodite_Limits.Max_Gallery_Pages, Number(custom.maxGalleryPages) || Aphrodite_Limits.Max_Gallery_Pages)),
    defaultPageSize: Math.max(6, Math.min(36, Number(custom.defaultPageSize) || Aphrodite_Limits.Default_Page_Size)),
    allowBrowserFallback: custom.allowBrowserFallback !== false,
    userBlockRules: Array.isArray(custom.userBlockRules) ? custom.userBlockRules : []
  };
}
