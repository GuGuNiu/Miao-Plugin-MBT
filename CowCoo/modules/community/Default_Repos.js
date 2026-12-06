import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";

export const DefaultRepos = {
    
    "何日见": {
        default: true,
        order: 1,
        aboutDisplay: "喵喵插件原神星铁高质量面板图",
        url: Unseal_Text(["gSZp1afZgnV4l1O9OMAS", "3L3OflrLiitzJwIzQpys", "hedXc1nH_r97O1hEnsM"]),
        canonicalId: "herijian1/characterpic1",
        mirrors: Unseal_List([
            ["ii2WH3JgIiPwR5eGirrG", "tdqfv0gGNbAZfCJJ04m9", "_ZuoKx8W5weNPEzsDOQ"],
            ["kzRF19oJCeetpu8UbQr", "uoFHuHuR_w-G2NJulE-", "qgp6HNGI2I5K8JkxJC"]
        ])
    },
    
    "夜": {
        url: Unseal_Text(["nDtTXFWOBI2aNsPUNIvZ", "Qbe9_EiMnllwDmHKPy6t", "G9PHFz2HXYpGtkCulsY"]),
        default: true,
        order: 2,
        aboutDisplay: "喵喵插件面板图",
        deployMode: "direct",
        ultraLarge: {
            transport: "auto",
            batchBytes: 52428800,
            concurrency: 3,
            probeBytes: 4194304,
            maxConcurrent: 2,
            forceCleanupMs: 10000,
            diskSpaceExemptGB: 100
        }
    },

    "阿修": {
        default: true,
        order: 3,
        aboutDisplay: "Yunzai的原神&星铁面板图图库",
        url: Unseal_Text(["pQLmXg0PIdOeBwZKmU79CFb", "MrJ7ja8FFxVFwZi0n8k6JzH", "A8p4pU5qQBe3aPoqbVHdY"]),
        canonicalId: "axiucn/miao-plugin-profileimg"
    },

};

export default DefaultRepos;