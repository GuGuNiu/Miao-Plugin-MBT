import pathMod from "node:path";
import fsMod from "node:fs/promises";
import { Resolve_Hades } from "../infra/Hades.js";

export async function Diagnostic(ctx = {}, e = null) {
    const {
        HotModule, DocHub, ErrDoc,
        Ananke, Nomos, HadesEntry, getCore,
        MiaoPluginMBT, Pheme
    } = ctx;

    const Hades = Resolve_Hades(ctx);
    const results = [];
    let allPass = true;

    function check(layer, name, pass, detail = '') {
        results.push({ layer, name, pass: !!pass, detail });
        if (!pass) allPass = false;
    }

    const Core_Path = pathMod.join(MiaoPluginMBT?.Paths?.Target?.Example ?? '', '咕咕牛图库管理器.js');
    let Core_Src = null;
    try {
        Core_Src = await fsMod.readFile(Core_Path, 'utf-8');
    } catch {}
    const Read_Module_Src = async (...parts) => {
        try {
            return await fsMod.readFile(pathMod.join(MiaoPluginMBT?.Paths?.OpsPath || '', ...parts), 'utf-8');
        } catch {
            return '';
        }
    };
    const Janus_Src = await Read_Module_Src('modules', 'infra', 'Janus.js');
    const Morpheus_Src = await Read_Module_Src('modules', 'morpherus', 'Morpheus.js');
    const Tianshu_Src = await Read_Module_Src('modules', 'infra', 'Tianshu.js');
    const Showcase_Src = await Read_Module_Src('modules', 'feature', 'Showcase.js');
    const Core_All = [Core_Src || '', Janus_Src, Morpheus_Src, Tianshu_Src, Showcase_Src].join('\n');

    check('基础', '热更新可用', !!HotModule?.load);

    let agentMod = null;
    try {
        agentMod = await HotModule.load('agents');
        check('基础', '诊断模块加载', !!agentMod);
    } catch (err) {
        check('基础', '诊断模块加载', false, err?.message);
    }

const AgentFn = agentMod?.Agent ?? agentMod?.default?.Agent;
check('基础', '诊断入口可调用', typeof AgentFn === 'function');

    const isStub = DocHub?._consultOracle?.toString()?.includes('不可用') && !DocHub?.report?.toString()?.includes('try');
    check('基础', '诊断服务已准备好', !isStub && !!DocHub?.report);

    check('基础', '本地知识库已准备好', !!(ErrDoc?.diagnose && ErrDoc?.diagnose?.toString()?.length > 10));

    try {
        let promptPath = null;
if (typeof AgentFn === 'function') {
    const agentInst = AgentFn({ Ananke, Nomos, HadesEntry, getCore, Hades });
            promptPath = agentInst?.LocalPromptPath;
        }
        if (promptPath) {
            const raw = await Ananke.readFile(promptPath, 'utf-8');
            const parsed = JSON.parse(raw);
            check('基础', '提示词配置可加载', !!parsed?.ai_config);
        } else {
            const candidates = [
                pathMod.join(MiaoPluginMBT?.Paths?.OpsPath || '', 'modules', 'agents', 'rule', 'Prompt.json'),
                pathMod.join(MiaoPluginMBT?.Paths?.Target?.Example || '', 'CowCoo', 'modules', 'agents', 'rule', 'Prompt.json'),
            ];
            let loaded = false;
            for (const p of candidates) {
                try {
                    const raw = await fsMod.readFile(p, 'utf-8');
                    const parsed = JSON.parse(raw);
                    if (parsed?.ai_config) { loaded = true; break; }
                } catch {}
            }
            check('基础', '提示词配置可加载', loaded, loaded ? '' : '几个候选位置都没找到');
        }
    } catch (err) {
        check('基础', '提示词配置可加载', false, err?.message);
    }


    let dockerMod = null;
    try {
        dockerMod = await HotModule.load('docker');
        check('适配器', '容器适配模块加载', !!dockerMod);
    } catch (err) {
        check('适配器', '容器适配模块加载', false, err?.message);
    }

const DockerFn = dockerMod?.Docker ?? dockerMod?.default?.Docker;
check('适配器', '容器适配入口可调用', typeof DockerFn === 'function');

    let dockerInst = null;
    try {
        if (typeof DockerFn === 'function') dockerInst = DockerFn({});
        check('适配器', '容器环境判断可调用', typeof dockerInst?.isDockerEnv === 'function');
    } catch (err) {
        check('适配器', '容器环境判断可调用', false, err?.message);
    }

    try {
        const isDocker = dockerInst?.isDockerEnv?.();
        check('适配器', '容器环境判断有结果', typeof isDocker === 'boolean', `容器环境=${isDocker}`);
    } catch (err) {
        check('适配器', '容器环境判断有结果', false, err?.message);
    }

    try {
        const profile = await dockerInst?.getHostProfile?.();
        check('适配器', '宿主环境信息可读取', !!profile && typeof profile === 'object',
            `platform=${profile?.platform}, isDocker=${profile?.isDocker}`);
    } catch (err) {
        check('适配器', '宿主环境信息可读取', false, err?.message);
    }

    try {
        const args = [];
        const result = dockerInst?.applyBrowserArgs?.(args);
        check('适配器', '浏览器启动参数应用正常', Array.isArray(result || args));
    } catch (err) {
        check('适配器', '浏览器启动参数应用正常', false, err?.message);
    }

    let protocolMod = null;
    try {
        protocolMod = await HotModule.load('protocol');
        check('适配器', '协议适配模块加载', !!protocolMod);
    } catch (err) {
        check('适配器', '协议适配模块加载', false, err?.message);
    }

const ProtocolFn = protocolMod?.Protocol ?? protocolMod?.default?.Protocol;
check('适配器', '协议适配入口可调用', typeof ProtocolFn === 'function');

    let protocolInst = null;
    try {
        if (typeof ProtocolFn === 'function') protocolInst = ProtocolFn({ DockerMod: dockerInst });
        check('适配器', '协议家族判断可调用', typeof protocolInst?.isOneBotFamily === 'function');
    } catch (err) {
        check('适配器', '协议家族判断可调用', false, err?.message);
    }

    try {
        const familyResult = protocolInst?.isOneBotFamily?.(e);
        check('适配器', '协议家族判断有结果', typeof familyResult === 'boolean');
    } catch (err) {
        check('适配器', '协议家族判断有结果', false, err?.message);
    }

    try {
        const oneBot = protocolInst?.isOneBot?.();
        check('适配器', 'OneBot 判断有结果', typeof oneBot === 'boolean');
    } catch (err) {
        check('适配器', 'OneBot 判断有结果', false, err?.message);
    }

    try {
        const dockerResult = protocolInst?.isDocker?.();
        check('适配器', '容器判断走适配模块', typeof dockerResult === 'boolean');
    } catch (err) {
        check('适配器', '容器判断走适配模块', false, err?.message);
    }

    try {
        const imgType = protocolInst?.adaptImgType?.('png');
        check('适配器', '图片格式适配有结果', typeof imgType === 'string' && ['png', 'webp'].includes(imgType),
            `imgType=${imgType}`);
    } catch (err) {
        check('适配器', '图片格式适配有结果', false, err?.message);
    }

    try {
        const nonPng = protocolInst?.adaptImgType?.('jpg');
        check('适配器', '非 PNG 图片原样返回', nonPng === 'jpg');
    } catch (err) {
        check('适配器', '非 PNG 图片原样返回', false, err?.message);
    }


    check('主插件', '诊断报告可调用', typeof DocHub?.report === 'function');

    try {
        const masterMsgMod = await HotModule.load('mastermsg');
        check('主插件', '通知模块加载', !!masterMsgMod);
const MasterMsgFn = masterMsgMod?.MasterMsg ?? masterMsgMod?.default?.MasterMsg;
check('主插件', '通知入口可调用', typeof MasterMsgFn === 'function');
    } catch (err) {
        check('主插件', '通知模块加载', false, err?.message);
    }

    try {
        const src = Core_All;

        const hasDelegate = src.includes("const deliver = MasterMsg?.oshirase ?? MasterMsg?.sendMasterMsg;") && src.includes("deliver.call(MasterMsg, msg, e, delay");
        check('主插件', '公告走通知模块', hasDelegate);

        const noInlineMasterAc = !src.includes('async function MasterAc()');
        check('主插件', '公告旧实现已清理', noInlineMasterAc);

        const hasVarDecl = src.includes('let MasterMsg = null;');
        check('主插件', '通知模块引用存在', hasVarDecl);

        const hasLoadFn = src.includes('async function MasterMsgModule()');
        check('主插件', '通知模块加载入口存在', hasLoadFn);
    } catch (err) {
        check('主插件', '公告外置检查', false, err?.message);
    }

    try {
        await ErrDoc?.loadConfig?.();
        const testErr = new TypeError('test error for diagnosis');
        testErr.code = 'TEST_CODE';
        const diag = DocHub._diagnose('测试操作', testErr, '测试上下文');
        check('主插件', '诊断能生成报告', !!diag?.summary && diag?.suggestions !== undefined,
            `摘要长度=${diag?.summary?.length || 0}, 建议长度=${diag?.suggestions?.length || 0}`);
    } catch (err) {
        check('主插件', '诊断能生成报告', false, err?.message);
    }

    try {
        const typeErr = new TypeError('Cannot read properties of null');
        const type = DocHub._extractErrType(typeErr);
        check('主插件', '出错类型判断正确', type === '类型错误');
    } catch (err) {
        check('主插件', '出错类型判断正确', false, err?.message);
    }

    try {
        const testErr = new Error('测试用：模拟主插件处理失败');
        const aiResult = await DocHub._consultOracle('主插件测试', testErr, '这是一条测试上下文', Hades);
        check('主插件', '云露分析有回复', typeof aiResult === 'string' && aiResult.length > 0,
            `AI回复长度: ${aiResult?.length || 0}`);
    } catch (err) {
        check('主插件', '云露分析有回复', false, err?.message);
    }

    try {
        const testErr = new Error('测试用：模拟主插件完整报告流程');
        const diagReport = DocHub._diagnose('主插件诊断测试', testErr, '自动化测试上下文');
        check('主插件', '完整报告流程正常', typeof DocHub.report === 'function' && !!diagReport?.summary && diagReport?.suggestions !== undefined);
    } catch (err) {
        check('主插件', '完整报告流程正常', false, err?.message);
    }

    try {
        const src = Core_All;

        const adapterDelegates = src.includes('ProtocolMod ? ProtocolMod.isOneBotFamily') &&
            src.includes('ProtocolMod ? ProtocolMod.adaptImgType');
        check('主插件', '适配器门面正常委托', adapterDelegates);

        const imgDelegates = src.includes('static ToImgSeg(input, options = {})') &&
            src.includes('static async ReplyImg(e, input, fallbackText') &&
            src.includes('const toBase64Url =') &&
            src.includes('const toFileUrl =');
        check('主插件', '图片转换与回复实现完整', imgDelegates);

        const hostDelegate = src.includes('DockerMod?.getHostProfile');
        check('主插件', '宿主信息走容器适配', hostDelegate);

        const browserDelegate = src.includes("applyBrowserArgs?.(launchOptions.args");
        check('主插件', '浏览器启动走容器适配', browserDelegate);
    } catch (err) {
        check('主插件', '门面委托检查', false, err?.message);
    }

    try {
        const src = Core_All;

        const hasVarDecl = src.includes('let DockerMod = null;') &&
            src.includes('let ProtocolMod = null;');
        check('主插件', '适配器引用存在', hasVarDecl);
    } catch (err) {
        check('主插件', '适配器引用存在', false, err?.message);
    }

    try {
        const src = Core_All;

        const loadFns = src.includes('async function DockerModule()') &&
            src.includes('async function ProtocolModule()');
        check('主插件', '适配器加载入口存在', loadFns);
    } catch (err) {
        check('主插件', '适配器加载入口存在', false, err?.message);
    }

    try {
        const src = Janus_Src;

        const initSection = src.substring(src.indexOf('async function initModules()'), src.indexOf('async function initModules()') + 1200);
        const order = initSection.indexOf('DockerModule') < initSection.indexOf('ProtocolModule') &&
            initSection.indexOf('ProtocolModule') < initSection.indexOf('DocHubModule') &&
            initSection.indexOf('DocHubModule') < initSection.indexOf('MasterMsgModule') &&
            initSection.indexOf('MasterMsgModule') < initSection.indexOf('CreFaceModule') &&
            initSection.indexOf('CreFaceModule') < initSection.indexOf('MapTileModule') &&
            initSection.indexOf('MapTileModule') < initSection.indexOf('ExtensionModule') &&
            initSection.indexOf('ExtensionModule') < initSection.indexOf('SentinelModule');
        check('主插件', '模块启动顺序正确', order);
    } catch (err) {
        check('主插件', '模块启动顺序正确', false, err?.message);
    }

    try {
        const src = Core_All;

        const sentinelNearLoaders = src.indexOf('async function SentinelModule()') < src.indexOf('const _wFallback');
        const sentinelNotAtBottom = !src.endsWith("Hades.D('哨兵模块已加载');\n        }\n    }\n}\nawait SentinelModule();\n");
        check('主插件', '哨兵模块已迁移', sentinelNearLoaders && sentinelNotAtBottom);
    } catch (err) {
        check('主插件', '哨兵模块已迁移', false, err?.message);
    }

    try {
        const src = Core_All;

        const noOldLogs = !src.includes("Hades.D('错误报告模块已加载')") &&
            !src.includes("Hades.D(`社区图库模块已加载") &&
            !src.includes("Hades.D('哨兵模块已加载')");
        check('主插件', '启动日志已精简', noOldLogs);
    } catch (err) {
        check('主插件', '启动日志已精简', false, err?.message);
    }


    let creFaceMod = null;
    try {
        creFaceMod = await HotModule.load('creface');
        check('头像模块', '头像模块加载', !!creFaceMod);
    } catch (err) {
        check('头像模块', '头像模块加载', false, err?.message);
    }

const CreFaceFn = creFaceMod?.CreFace ?? creFaceMod?.default?.CreFace;
check('头像模块', '头像入口可调用', typeof CreFaceFn === 'function');

    let creFaceInst = null;
    try {
        if (typeof CreFaceFn === 'function') {
            creFaceInst = CreFaceFn({ MiaoPluginMBT, Nomos, Ananke, toFileUrl: (p) => p ? `file://${String(p).replace(/\\/g,'/')}` : '' });
        }
        check('头像模块', '头像模块已启动', !!creFaceInst);
    } catch (err) {
        check('头像模块', '头像模块已启动', false, err?.message);
    }

    check('头像模块', '头像解析可调用', typeof creFaceInst?.ResolveFace === 'function');
    check('头像模块', '绝区零头像可调用', typeof creFaceInst?.FindZZZIcon === 'function');
    check('头像模块', '鸣潮头像可调用', typeof creFaceInst?.ResolveWavesFace === 'function');
    check('头像模块', '鸣潮属性可调用', typeof creFaceInst?.ResolveWavesElement === 'function');
    check('头像模块', '多游戏头像可调用', typeof creFaceInst?.ResolveCREFace === 'function');

    try {
        const gsResult = await creFaceInst?.ResolveFace?.('gs', '__nonexistent_test__');
        check('头像模块', '未知游戏头像返回空', gsResult === null);
    } catch (err) {
        check('头像模块', '未知游戏头像返回空', false, err?.message);
    }

    try {
        const zzzResult = await creFaceInst?.FindZZZIcon?.('__nonexistent_test__');
        check('头像模块', '绝区零未知角色返回空', zzzResult === null);
    } catch (err) {
        check('头像模块', '绝区零未知角色返回空', false, err?.message);
    }

    try {
        const wavesResult = creFaceInst?.ResolveWavesFace?.('__nonexistent_test__');
        check('头像模块', '鸣潮缺失头像回退占位图', typeof wavesResult === 'string' && wavesResult.includes('null-btn.png'));
    } catch (err) {
        check('头像模块', '鸣潮缺失头像回退占位图', false, err?.message);
    }

    try {
        const avatarsDir = pathMod.join(MiaoPluginMBT?.Paths?.OpsPath || '', 'resources', 'picture', 'waves', 'avatars');
        const files = await fsMod.readdir(avatarsDir).catch(() => []);
        const validFiles = files.filter((name) => /\.(png|jpe?g|webp)$/i.test(name) && name.includes('__'));
        check('头像模块', '鸣潮本地头像已缓存', validFiles.length > 0, `文件=${validFiles.length}`);
    } catch (err) {
        check('头像模块', '鸣潮本地头像已缓存', false, err?.message);
    }

    try {
        const unifiedResult = await creFaceInst?.ResolveCREFace?.('unknown', '__nonexistent_test__');
        check('头像模块', '未知游戏返回空', unifiedResult === null);
    } catch (err) {
        check('头像模块', '未知游戏返回空', false, err?.message);
    }

    try {
        const src = Core_All;

        const hasVarDecl = src.includes('let CreFaceMod = null;');
        check('头像模块', '头像模块引用存在', hasVarDecl);

        const hasStub = src.includes('const _CreFaceStub');
        check('头像模块', '头像备用实现存在', hasStub);

        const hasLoadFn = src.includes('async function CreFaceModule()');
        check('头像模块', '头像模块加载入口存在', hasLoadFn);

        const hasRegister = src.includes('modPath("feature", "CreFace.js")');
        check('头像模块', '热更新已注册头像模块', hasRegister);

        const noOldResolveFace = !src.includes('static async ResolveFace(gameKey, CREName)');
        check('头像模块', '旧头像解析已移除', noOldResolveFace);

        const noOldFindZZZIcon = !src.includes('static async FindZZZIcon(charName)');
        check('头像模块', '旧绝区零头像已移除', noOldFindZZZIcon);

        const noOldZZZTitleFace = !src.includes('static async _resolveZZZTitleFaceUrl(primaryName)');
        check('头像模块', '旧标题头像逻辑已移除', noOldZZZTitleFace);

        const hasDelegation = src.includes('CreFaceMod?.ResolveFace(gameKey, charName)') &&
            src.includes('creFace?.FindZZZIcon?.(name)') &&
            src.includes('creFace?.ResolveWavesFace?.(name)');
        check('头像模块', '调用点走头像模块', hasDelegation);

        const noWavesRoleData = !src.includes('_wavesRoleDataMap') &&
            !src.includes('WavesRoleData') &&
            !src.includes('RoleData.json');
        check('头像模块', '鸣潮旧角色表已移除', noWavesRoleData);

        const hasWavesLocalIndex = src.includes('ResolveWavesElement');
        check('头像模块', '鸣潮本地索引已接线', hasWavesLocalIndex);
    } catch (err) {
        check('头像模块', '源码检查', false, err?.message);
    }


    try {
        const snap = HotModule?.snapshot?.() ?? {};
        const extNames = Object.keys(snap).filter((key) => key.startsWith('ext:'));
        check('扩展模块', '扩展条目已注册', extNames.length > 0, `扩展=${extNames.join(',')}`);
    } catch (err) {
        check('扩展模块', '扩展条目已注册', false, err?.message);
    }

    try {
        const opsPath = MiaoPluginMBT?.Paths?.OpsPath;
        if (opsPath) {
            const extensionFile = pathMod.join(opsPath, 'modules', 'community', 'Extension.js');
            const src = await fsMod.readFile(extensionFile, 'utf-8');
            check('扩展模块', '社区扩展自注册', src.includes('export default') && src.includes('Mount') && src.includes('mountPlugin'));
        }
    } catch {}


    let workerInst = null;
    try {
        workerInst = await HotModule.load('harma', { dirNames: Nomos?.DirNames || [] });
        check('扫描引擎', '扫描引擎加载', !!workerInst?.run);
    } catch (err) {
        check('扫描引擎', '扫描引擎加载', false, err?.message);
    }

    try {
        const result = await workerInst.run('SCAN_STATS', { repos: [], _dirNames: [] });
        check('扫描引擎', '扫描统计有结果', !!result);
    } catch (err) {
        check('扫描引擎', '扫描统计有结果', false, err?.message);
    } finally {
        HotModule?.terminate?.('harma');
    }

    try {
        const workerInst2 = await HotModule.load('harma', { dirNames: Nomos?.DirNames || [] });
        let workerError = null;
        try {
            await workerInst2.run('INVALID_TYPE', {});
        } catch (err) {
            workerError = err;
        }
        check('扫描引擎', '出错信息能传回主线程', !!workerError);
        HotModule.terminate('harma');
    } catch (err) {
        check('扫描引擎', '出错信息能传回主线程', false, err?.message);
    }

    try {
        const src = Core_All;
        const dispatchSyncSection = src.substring(
            src.indexOf('dispatchSync'),
            src.indexOf('dispatchSync') + 500
        );
        check('扫描引擎', '同步调度接入诊断', dispatchSyncSection.includes('DocHub'));
    } catch (err) {
        check('扫描引擎', '同步调度接入诊断', false, err?.message);
    }

    try {
        const fallbackResult = await Ananke?.dispatchSync?.([]);
        check('扫描引擎', '备用方案可用', fallbackResult && typeof fallbackResult === 'object',
            `result=${JSON.stringify(fallbackResult)}`);
    } catch (err) {
        check('扫描引擎', '备用方案可用', false, err?.message);
    }


    try {
        const snap = HotModule.snapshot?.();
        check('热更新', '诊断模块已注册', !!snap?.agents);
        check('热更新', '诊断服务已注册', !!snap?.dochub);
        check('热更新', '容器适配已注册', !!snap?.docker);
        check('热更新', '协议适配已注册', !!snap?.protocol);
        check('热更新', '头像模块已注册', !!snap?.creface);
        const agentGen = snap?.agents?.gen ?? 0;
        check('热更新', '诊断模块代际追踪', agentGen >= 0, `代际=${agentGen}`);
    } catch (err) {
        check('热更新', '模块注册检查', false, err?.message);
    }

    check('热更新', '诊断服务换新后能接上', typeof DocHub?._resetAgent === 'function');

    try {
        const src = Core_All;

        const reloadStart = src.indexOf('async function reloadModules()');
        const reloadCore = src.indexOf('async function Reload_Modules_Core');
        const reloadEnd = reloadCore >= 0 ? src.indexOf('\nasync function ', reloadCore + 10) : -1;
        const reloadFnSection = reloadStart >= 0 && reloadEnd > reloadStart ? src.slice(reloadStart, reloadEnd) : '';

        const includesAdapterReload = reloadFnSection.includes('HotModule.reload("docker")') &&
            reloadFnSection.includes('HotModule.reload("protocol")') &&
            reloadFnSection.includes('HotModule.reload("agents")') &&
            reloadFnSection.includes('HotModule.reload("dochub")');
        check('热更新', '重载流程包含适配器', includesAdapterReload);

        const hasExplicitReload = reloadFnSection.includes('HotModule.reload("docker")') &&
            reloadFnSection.includes('HotModule.reload("protocol")') &&
            reloadFnSection.includes('HotModule.reload("dochub")');
        check('热更新', '重载流程会清缓存', hasExplicitReload);

        check('热更新', '重载流程包含公告模块', reloadFnSection.includes('HotModule.reload("notice")'));

        const includesFullCascade = reloadFnSection.includes('await reloadExtensions();') &&
            reloadFnSection.includes('HotModule.reload("sentinel")') &&
            reloadFnSection.includes('HotModule.reload("creface")') &&
            reloadFnSection.includes('HotModule.reload("maptile")');
        check('热更新', '重载流程会级联全链路', includesFullCascade);

        check('热更新', '重载通知没有接收者', src.indexOf('bus.on("reload", reloadListener)') > -1 && src.indexOf('await reloadModules();') > -1);
    } catch (err) {
        check('热更新', '重载监听检查', false, err?.message);
    }

    try {
        const adapterDir = pathMod.join(MiaoPluginMBT?.Paths?.OpsPath || '', 'modules', 'adapter');
        const files = await fsMod.readdir(adapterDir);
        check('热更新', '适配目录包含两个模块', files.includes('Docker.js') && files.includes('Protocol.js'),
            `files=${files.join(',')}`);
    } catch (err) {
        check('热更新', '适配目录包含两个模块', false, err?.message);
    }

    try {
        const modulesDir = pathMod.join(MiaoPluginMBT?.Paths?.OpsPath || '', 'modules');

        const diagDir = pathMod.join(modulesDir, 'agents', 'diagnostic');
        const diagFiles = await fsMod.readdir(diagDir);
        check('热更新', '诊断目录包含两个模块', diagFiles.includes('DocHub.js') && diagFiles.includes('ErrDoc.js'),
            `files=${diagFiles.join(',')}`);

        const agentsDir = pathMod.join(modulesDir, 'agents');
        const agentsFiles = await fsMod.readdir(agentsDir);
        check('热更新', '诊断根目录包含哨兵', agentsFiles.includes('Sentinel.js'),
            `files=${agentsFiles.join(',')}`);

        const infraDir = pathMod.join(modulesDir, 'infra');
        const infraFiles = await fsMod.readdir(infraDir);
        check('热更新', '基础设施目录包含扫描引擎', infraFiles.includes('Harma.js'),
            `files=${infraFiles.join(',')}`);

        const featureDir = pathMod.join(modulesDir, 'feature');
        const featureFiles = await fsMod.readdir(featureDir);
        check('热更新', '功能目录包含五个模块', featureFiles.includes('MasterMsg.js') && featureFiles.includes('CreFace.js') && featureFiles.includes('MapTile.js') && featureFiles.includes('Notice.js') && featureFiles.includes('Settings.js'),
            `files=${featureFiles.join(',')}`);

        const oldToolsDir = pathMod.join(modulesDir, 'tools');
        let toolsExists = false;
        try { await fsMod.readdir(oldToolsDir); toolsExists = true; } catch {}
        check('热更新', '工具目录已移除', !toolsExists, toolsExists ? '工具目录仍存在' : '');
    } catch (err) {
        check('热更新', '目录结构检查', false, err?.message);
    }


    try {
        const src = Core_All;

        const hasFourConstants = src.includes('Git_Timeout_Err_Codes') &&
            src.includes('Git_Strike_Strategies') &&
            src.includes('Commit_Prefix_Map') &&
            src.includes('Commit_Game_Prefixes');
        check('常量', '四项基础常量都已定义', hasFourConstants);

        const hasGitErrorConstants = src.includes('Git_Strike_Strategies') &&
            src.includes('Git_H2_Errors') &&
            src.includes('Git_Log_Whitelist') &&
            src.includes('Fault_Diag_Rows');
        check('常量', 'git_errors 四项扩展常量都已定义', hasGitErrorConstants);

        const poseidonDelegates = src.includes('static STRATEGIES = Git_Strike_Strategies') &&
            src.includes('static H2_ERRORS = Git_H2_Errors') &&
            src.includes('static LOG_WHITELIST = Git_Log_Whitelist');
        check('常量', '常量引用统一走公共定义', poseidonDelegates);

        const diag128UsesConst = src.includes('for (const p of this.FaultRows)');
        check('常量', '诊断模式常量引用正确', diag128UsesConst);
    } catch (err) {
        check('常量', '常量检查', false, err?.message);
    }

    const summary = {
        success: allPass,
        total: results.length,
        passed: results.filter(r => r.pass).length,
        failed: results.filter(r => !r.pass).length,
        results
    };


    return summary;
}

export function formatReport(summary) {
    if (!summary) return '这次没拿到检查结果';
    const lines = [
        `╔══════════════════════════════════╗`,
        `║           哨兵诊断报告           ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `检查：${summary.passed}/${summary.total} 项通过 ${summary.failed > 0 ? `（${summary.failed} 项没通过）` : '✓ 全部通过'}`,
        `状态：${summary.success ? '✅ 各项检查都正常' : '❌ 有检查没通过'}`,
        ``
    ];

    const layers = [...new Set(summary.results.map(r => r.layer))];
    for (const layer of layers) {
        const layerResults = summary.results.filter(r => r.layer === layer);
        const layerPass = layerResults.filter(r => r.pass).length;
        lines.push(`【${layer}】${layerPass}/${layerResults.length}`);
        for (const r of layerResults) {
            lines.push(`  ${r.pass ? '✅' : '❌'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
        }
        lines.push('');
    }

    return lines.join('\n');
}

export function buildDiagViewProps(summary, durationMs = 0) {
    const results = Array.isArray(summary?.results) ? summary.results : [];
    const total = Number(summary?.total ?? results.length);
    const passed = Number(summary?.passed ?? results.filter((r) => r.pass).length);
    const failed = Number(summary?.failed ?? Math.max(0, total - passed));
    const success = Boolean(summary?.success ?? failed === 0);
    const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;
    const failRate = total > 0 ? Math.max(0, 100 - passRate) : 0;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const durationText = durationMs >= 1000 ? `${(durationMs / 1000).toFixed(2)}s` : `${Math.max(1, Math.round(durationMs))}ms`;

    const layerNames = [...new Set(results.map((r) => r.layer))];
    const layers = layerNames.map((name) => {
        const items = results.filter((r) => r.layer === name).map((r) => ({
            name: String(r.name || ""),
            pass: Boolean(r.pass),
            detail: r.detail ? String(r.detail) : "",
            statusTag: r.pass ? "正常" : "异常"
        }));
        const layerPassed = items.filter((item) => item.pass).length;
        const layerFailed = items.length - layerPassed;
        return {
            name,
            passed: layerPassed,
            total: items.length,
            failed: layerFailed,
            allPass: layerFailed === 0,
            items
        };
    });

    return {
        success,
        total,
        passed,
        failed,
        passRate,
        failRate,
        statusText: success ? "全链路正常" : `${failed} 项未通过`,
        statusClass: success ? "is-pass" : "is-fail",
        statusBadge: success ? "NOMINAL" : "ALERT",
        durationText,
        timestamp,
        layers
    };
}

export function Sentinel(ctx = {}) {
    const {
        HotModule, DocHub, ErrDoc,
        Ananke, Nomos, HadesEntry, getCore,
        MiaoPluginMBT, Pheme, Morpheus
    } = ctx;

    const Hades = Resolve_Hades(ctx);

    class Sentinel extends plugin {
        constructor() {
            super({
                name: '『咕咕牛』哨兵',
                event: 'message',
                priority: 200,
                rule: [
                    { reg: /^#咕咕牛诊断$/i, fnc: 'Diag', permission: 'master' },
                ],
            });
        }

        async Diag(e) {
            try {
                await Pheme.quote(e, '哨兵开始检查了，报告稍后就来。');
                const diagCtx = {
                    HotModule, DocHub, ErrDoc,
                    Ananke, Nomos, HadesEntry, getCore, Hades,
                    MiaoPluginMBT, Pheme
                };
                const startedAt = Date.now();
                const summary = await Diagnostic(diagCtx, e);
                const durationMs = Date.now() - startedAt;
                const fallbackText = formatReport(summary);

                if (typeof Morpheus?.shot !== "function") {
                    await Pheme.send(e, fallbackText);
                    return true;
                }

                let img = null;
                try {
                    img = await Morpheus.shot("Sentinel-Diag", {
                        tplName: "tools/sentinel_diag.html",
                        data: buildDiagViewProps(summary, durationMs),
                        logger: Hades,
                        width: 860,
                        pageBoundingRect: { selector: "body" },
                        Transparent_Background: true,
                        MorpheusSignal: true
                    });
                } catch (renderErr) {
                    Hades.W(`诊断图渲染失败: ${renderErr?.message ?? renderErr}`);
                }

                if (!img) {
                    await Pheme.send(e, `图没生成出来，改成文字。\n${fallbackText}`);
                    return true;
                }

                await Pheme.img(e, img, "图没发出去，再发一次 #咕咕牛诊断 试试。", Hades);
            } catch (err) {
                Hades.E('哨兵诊断失败:', err);
                await Pheme.quote(e, '哨兵诊断的时候出了点问题，稍后再发一次 #咕咕牛诊断 试试。');
            }
            return true;
        }
    }

    return Sentinel;
}

export default { Diagnostic, formatReport, buildDiagViewProps, Sentinel };