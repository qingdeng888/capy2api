const STYLE = `
:root{--bg:#0b0e17;--panel:rgba(148,163,184,.055);--border:rgba(148,163,184,.14);--border2:rgba(148,163,184,.28);
--text:#e6edf6;--text2:#8b98b4;--text3:#5b6b89;--accent:#22d3ee;--green:#34d399;--amber:#f59e0b;--red:#f87171;
--grad:linear-gradient(135deg,#22d3ee,#34d399);--radius:14px;--radius-sm:9px}
[data-theme="light"]{--bg:#f3f5fa;--panel:rgba(255,255,255,.72);--border:rgba(15,23,42,.12);--border2:rgba(15,23,42,.26);
--text:#0f172a;--text2:#57617a;--text3:#8a94ab;--accent:#0891b2;--green:#059669;--amber:#b45309;--red:#dc2626;
--grad:linear-gradient(135deg,#0891b2,#059669)}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter','Segoe UI','PingFang SC','Microsoft YaHei',system-ui,sans-serif;background:var(--bg);color:var(--text);font-size:14px;line-height:1.55;min-height:100vh}
body::before{content:'';position:fixed;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(900px 500px at 85% -10%,rgba(34,211,238,.09),transparent 60%),radial-gradient(800px 500px at -10% 110%,rgba(52,211,153,.07),transparent 60%),var(--bg)}
.mono,code{font-family:'JetBrains Mono','Cascadia Code',Consolas,monospace;font-size:12px}
a{color:var(--accent)}
.layout{display:flex;min-height:100vh}
.sidebar{width:228px;background:var(--panel);backdrop-filter:blur(14px);border-right:1px solid var(--border);padding:18px 10px;flex-shrink:0;display:flex;flex-direction:column;position:sticky;top:0;height:100vh;overflow-y:auto}
.sidebar h1{font-size:15px;font-weight:700;padding:2px 8px 14px;border-bottom:1px solid var(--border);margin-bottom:10px;display:flex;align-items:center;gap:8px}
.logo{width:28px;height:28px;border-radius:8px;background:var(--grad);display:inline-flex;align-items:center;justify-content:center;font-size:14px;color:#04121a;font-weight:800}
.brand{background:var(--grad);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.nav-item{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;cursor:pointer;color:var(--text2);font-size:13.5px;margin-bottom:2px;transition:.18s}
.nav-item:hover{color:var(--text);background:rgba(148,163,184,.09)}
.nav-item.active{color:var(--text);background:linear-gradient(90deg,rgba(34,211,238,.16),rgba(34,211,238,.04));font-weight:600}
.side-foot{margin-top:auto;padding-top:12px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text3);display:flex;flex-direction:column;gap:8px}
.main{flex:1;padding:24px 30px 60px;min-width:0;max-width:1500px;width:100%;margin:0 auto}
h2{font-size:20px;margin-bottom:16px;font-weight:700}
.page{display:none}.page.active{display:block;animation:rise .3s ease both}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(158px,1fr));gap:13px;margin-bottom:22px}
.card{background:var(--panel);border:1px solid var(--border);border-radius:var(--radius);padding:16px}
.card .num{font-size:28px;font-weight:700;font-variant-numeric:tabular-nums}
.card .label{font-size:12px;color:var(--text2);margin-top:4px}
.num.green{color:var(--green)}.num.amber{color:var(--amber)}.num.red{color:var(--red)}.num.blue{color:var(--accent)}
.section{background:var(--panel);border:1px solid var(--border);border-radius:var(--radius);padding:18px;margin-bottom:18px}
.section h3{font-size:14.5px;margin-bottom:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.section h3 .sp{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.hint{font-size:12px;color:var(--text3);line-height:1.7}
.btn{padding:7px 14px;border-radius:var(--radius-sm);border:1px solid var(--border2);background:transparent;color:var(--text);font-size:12.5px;cursor:pointer;font-family:inherit;transition:.16s;white-space:nowrap}
.btn:hover{border-color:var(--accent);color:var(--accent)}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.primary{background:var(--grad);border-color:transparent;color:#04121a;font-weight:600}
.btn.primary:hover{opacity:.88;color:#04121a}
.btn.danger{color:var(--red);border-color:rgba(248,113,113,.4)}
.btn.danger:hover{border-color:var(--red);color:var(--red)}
.btn.sm{padding:4px 9px;font-size:11.5px}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
label.fl{display:block;font-size:12px;color:var(--text2);margin:0 0 5px}
input,select,textarea{width:100%;padding:9px 12px;border-radius:var(--radius-sm);border:1px solid var(--border2);background:rgba(148,163,184,.06);color:var(--text);font-size:13px;font-family:inherit}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--accent)}
textarea{resize:vertical;min-height:120px;font-family:'JetBrains Mono',Consolas,monospace;font-size:12px}
.field{margin-bottom:13px}.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:13px}
.tabs{display:flex;gap:6px;margin-bottom:16px;border-bottom:1px solid var(--border);flex-wrap:wrap}
.tab{padding:8px 14px;cursor:pointer;font-size:13px;color:var(--text2);border-bottom:2px solid transparent;margin-bottom:-1px}
.tab.active{color:var(--accent);border-bottom-color:var(--accent);font-weight:600}
.tabc{display:none}.tabc.active{display:block}
.tw{overflow-x:auto;border-radius:var(--radius-sm)}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th{text-align:left;padding:9px 10px;color:var(--text2);font-weight:600;font-size:11.5px;text-transform:uppercase;letter-spacing:.4px;border-bottom:1px solid var(--border);white-space:nowrap}
td{padding:10px;border-bottom:1px solid var(--border);vertical-align:middle}
tbody tr:hover{background:rgba(148,163,184,.05)}
tbody tr:last-child td{border-bottom:none}
.st{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:20px;font-size:11px;font-weight:600;white-space:nowrap}
.st::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}
.st.active{color:var(--green);background:rgba(52,211,153,.13)}
.st.cooldown{color:var(--amber);background:rgba(245,158,11,.13)}
.st.expired{color:var(--red);background:rgba(248,113,113,.13)}
.st.disabled{color:var(--text3);background:rgba(148,163,184,.13)}
.acts{display:flex;gap:5px;flex-wrap:wrap}
.empty{text-align:center;padding:34px 16px;color:var(--text3);font-size:13px}
.toast{position:fixed;top:18px;right:18px;z-index:99;display:flex;flex-direction:column;gap:8px;max-width:380px}
.tt{padding:11px 15px;border-radius:var(--radius-sm);background:var(--panel);backdrop-filter:blur(14px);border:1px solid var(--border2);font-size:13px;box-shadow:0 8px 26px rgba(0,0,0,.3);animation:rise .22s ease both;word-break:break-word}
.tt.ok{border-left:3px solid var(--green)}.tt.err{border-left:3px solid var(--red)}.tt.info{border-left:3px solid var(--accent)}
.drop{border:2px dashed var(--border2);border-radius:var(--radius);padding:30px 18px;text-align:center;cursor:pointer;transition:.18s}
.drop:hover,.drop.over{border-color:var(--accent);background:rgba(34,211,238,.05)}
.kv{display:grid;grid-template-columns:auto 1fr;gap:7px 16px;font-size:12.5px}
.kv dt{color:var(--text2)}.kv dd{word-break:break-all}
.bar{height:5px;border-radius:3px;background:rgba(148,163,184,.16);overflow:hidden;margin-top:5px}
.bar>i{display:block;height:100%;background:var(--grad)}
.mask{position:fixed;inset:0;background:rgba(3,6,12,.68);backdrop-filter:blur(4px);z-index:80;display:none;align-items:center;justify-content:center;padding:20px}
.mask.on{display:flex}
.modal{background:var(--bg);border:1px solid var(--border2);border-radius:var(--radius);padding:22px;width:100%;max-width:460px;max-height:88vh;overflow:auto}
.modal h3{font-size:15px;margin-bottom:14px}
.login{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
.login .box{width:100%;max-width:370px;background:var(--panel);border:1px solid var(--border);border-radius:18px;padding:30px;backdrop-filter:blur(14px)}
.login .logo{width:46px;height:46px;border-radius:13px;font-size:22px;margin:0 auto 14px}
.login h1{font-size:19px;text-align:center;margin-bottom:5px}
.login p{text-align:center;color:var(--text2);font-size:12.5px;margin-bottom:20px}
.err{color:var(--red);font-size:12.5px;margin-top:10px;min-height:18px;text-align:center}
.chk{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text);cursor:pointer;padding:6px 0}
.chk input{width:16px;height:16px;flex-shrink:0;margin:0;accent-color:var(--accent);cursor:pointer}
.out{margin-top:10px;padding:12px 14px;border-radius:var(--radius-sm);border:1px solid var(--border);background:rgba(148,163,184,.05);font-size:13px;line-height:1.75;white-space:pre-wrap;word-break:break-word;max-height:420px;overflow:auto}
.out.empty-out{color:var(--text3);text-align:center;padding:26px 14px;white-space:normal}
.verdict{display:flex;align-items:center;gap:9px;padding:13px 15px;border-radius:var(--radius-sm);border:1px solid var(--border2);margin-bottom:12px;font-size:13.5px}
.verdict.pass{border-color:rgba(52,211,153,.45);background:rgba(52,211,153,.09)}
.verdict.bad{border-color:rgba(248,113,113,.45);background:rgba(248,113,113,.09)}
.verdict b{font-size:14px}
.verdict .sub{margin-left:auto;color:var(--text2);font-size:12px;white-space:nowrap}
.u-range{display:flex;gap:6px;flex-wrap:wrap}
.u-range .btn.active,.u-metric .btn.active{background:var(--grad);border-color:transparent;color:#04121a;font-weight:600}
.uchart{width:100%;height:auto;display:block;margin-top:4px}
.uchart .gl{stroke:var(--border);stroke-dasharray:3 4}
.uchart .lbl{fill:var(--text3);font-size:10px}
.uchart .ylbl{fill:var(--text3);font-size:10px;text-anchor:end}
.uchart .bar-credits{fill:var(--accent);opacity:.85}
.uchart .bar-tokens{fill:var(--green);opacity:.85}
.uchart .bar-requests{fill:var(--amber);opacity:.85}
.uchart .area{fill:var(--accent);opacity:.14}
.uchart .line{fill:none;stroke:var(--accent);stroke-width:2}
.uchart .dot{fill:var(--accent)}
.ushare{min-width:86px}
@media(max-width:860px){.layout{flex-direction:column}.sidebar{width:100%;height:auto;position:static;flex-direction:row;flex-wrap:wrap;align-items:center;padding:10px}
.sidebar h1{border:none;margin:0 10px 0 0;padding:0}.nav-item{padding:7px 10px;font-size:12.5px}.side-foot{margin:0;border:none;padding:0;flex-direction:row}.main{padding:16px 14px 44px}}
`;

const THEME_JS = `
function applyTheme(t){document.documentElement.setAttribute('data-theme',t);localStorage.setItem('cy_theme',t)}
applyTheme(localStorage.getItem('cy_theme')||'dark');
function toggleTheme(){applyTheme(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark')}
`;

export function loginPage() {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>登录 · Capy2API 管理后台</title><style>${STYLE}</style></head>
<body><div class="login"><div class="box">
<div class="logo">C</div>
<h1><span class="brand">Capy2API</span> 管理后台</h1>
<p>Capy AI 反代网关 · 多账号池 · Web 控制台</p>
<form id="f">
  <div class="field"><label class="fl">后台密码</label>
    <input type="password" id="pw" autocomplete="current-password" autofocus></div>
  <button class="btn primary" style="width:100%;padding:10px" type="submit">登 录</button>
  <div class="err" id="e"></div>
</form>
<div class="hint" style="text-align:center;margin-top:6px">
  密码由环境变量 <code>CAPY2API_ADMIN_PASSWORD</code>(或 <code>ADMIN_PASSWORD</code>)设定，登录后可在设置中修改</div>
</div></div>
<script>${THEME_JS}
document.getElementById('f').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('e');e.textContent='';
  try{
    var r=await fetch('/admin/api/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({password:document.getElementById('pw').value})});
    var j=await r.json();
    if(j.ok){location.href='/admin';return}
    e.textContent=j.error||'登录失败';
  }catch(err){e.textContent='网络错误: '+err.message}
});
</script></body></html>`;
}

export function adminPage() {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Capy2API · 管理后台</title><style>${STYLE}</style></head>
<body>
<div class="toast" id="toast"></div>
<div class="layout">
<aside class="sidebar">
  <h1><span class="logo">C</span> <span class="brand">Capy2API</span></h1>
  <div class="nav-item active" data-page="dash">📊 仪表盘</div>
  <div class="nav-item" data-page="accounts">👥 账号池</div>
  <div class="nav-item" data-page="import">📥 添加账号</div>
  <div class="nav-item" data-page="usage">📈 用量统计</div>
  <div class="nav-item" data-page="proxies">🌐 代理池</div>
  <div class="nav-item" data-page="keys">🔑 API Key</div>
  <div class="nav-item" data-page="models">🧠 模型</div>
  <div class="nav-item" data-page="selftest">🔌 API 连通测试</div>
  <div class="nav-item" data-page="logs">📜 请求日志</div>
  <div class="nav-item" data-page="settings">⚙️ 设置</div>
  <div class="side-foot">
    <div class="row" style="gap:6px">
      <button class="btn sm" onclick="toggleTheme()">🌓 主题</button>
      <button class="btn sm" onclick="logout()">退出</button>
    </div>
    <div id="foot">运行中…</div>
  </div>
</aside>
<main class="main">

<section class="page active" id="p-dash">
  <h2>仪表盘</h2>
  <div class="cards" id="dash-cards"></div>
  <div class="grid2">
    <div class="section">
      <h3>接入信息 <span class="sp"><button class="btn sm" onclick="loadDash()">刷新</button></span></h3>
      <dl class="kv" id="dash-info"></dl>
    </div>
    <div class="section">
      <h3>快速开始</h3>
      <div class="hint">把下面的 Base URL 与任意一个 API Key 填进 OpenAI 兼容客户端即可：</div>
      <pre class="mono" id="dash-curl" style="margin-top:10px;padding:12px;background:rgba(148,163,184,.08);border-radius:9px;overflow-x:auto;white-space:pre-wrap;word-break:break-all"></pre>
    </div>
  </div>
</section>

<section class="page" id="p-accounts">
  <h2>账号池</h2>
  <div class="section">
    <h3>账号列表 <span class="sp">
      <button class="btn sm" onclick="loadAccounts()">刷新列表</button>
      <button class="btn sm" onclick="setAllAccountsSelected(true)">全选</button>
      <button class="btn sm" onclick="setAllAccountsSelected(false)">取消全选</button>
      <button class="btn sm" id="acc-enable-selected" onclick="setSelectedAccountsEnabled(true)" disabled>启用选中</button>
      <button class="btn sm" id="acc-disable-selected" onclick="setSelectedAccountsEnabled(false)" disabled>停用选中</button>
      <button class="btn sm" id="acc-reset-selected" onclick="resetSelectedAccounts()" disabled>清空计数选中</button>
      <button class="btn sm danger" id="acc-delete-selected" onclick="deleteSelectedAccounts()" disabled>删除选中</button>
      <button class="btn sm" onclick="refreshAll()">全部刷新</button>
      <button class="btn sm" onclick="refreshAllBalances(this)">刷新余额</button>
      <button class="btn sm danger" onclick="clearAllThreads(this)">清除上游所有 Threads</button>
      <button class="btn sm primary" onclick="go('import')">添加账号</button>
      <button class="btn sm" onclick="location.href='/admin/api/accounts/export'">导出全部</button>
      <button class="btn sm danger" onclick="deleteAllAccounts()">清空账号池</button>
    </span></h3>
    <div class="hint" id="acc-bulk-bar" style="margin-bottom:6px"></div>
    <div class="hint" style="margin-bottom:10px">
      每个账号是一个独立 Capy 账号。对话需要该账号有一个在线设备——添加账号/探测/设备按钮会自动注册设备并建立无头设备隧道。
      「探测」会验证 Clerk 会话并刷新可用 API Key；「刷新」重新换取 API Key；「余额」走 Capy 公共 API。
    </div>
    <div class="tw"><table>
      <thead><tr><th style="width:34px"><input type="checkbox" id="acc-all" onchange="setAllAccountsSelected(this.checked)"></th>
        <th>名称</th><th>状态</th><th>余额</th><th>设备</th><th>代理</th><th>今日请求</th><th>累计请求</th>
        <th>今日 Tokens</th><th>最近使用</th><th>备注</th><th>操作</th></tr></thead>
      <tbody id="acc-body"><tr><td colspan="12" class="empty">加载中…</td></tr></tbody>
    </table></div>
  </div>
</section>

<section class="page" id="p-import">
  <h2>添加账号</h2>
  <div class="tabs">
    <div class="tab active" data-tab="t-pwd">邮箱密码(推荐)</div>
    <div class="tab" data-tab="t-code">邮箱验证码</div>
    <div class="tab" data-tab="t-cookie">Cookie 登录</div>
    <div class="tab" data-tab="t-paste">粘贴/导入 JSON</div>
    <div class="tab" data-tab="t-local">本机客户端导入</div>
  </div>

  <div class="tabc active" id="t-pwd">
    <div class="section">
      <h3>Capy 邮箱 + 密码登录</h3>
      <div class="hint">服务端直接走 Clerk 登录，自动创建账号、获取组织、签发 <code>capy_</code> API Key、注册设备。
        密码不会落盘。</div>
      <div class="grid2" style="margin-top:12px">
        <div class="field"><label class="fl">邮箱</label><input id="pl-email" type="email" autocomplete="username" spellcheck="false" placeholder="you@example.com"></div>
        <div class="field"><label class="fl">密码</label><input type="password" id="pl-pass" autocomplete="current-password"></div>
        <div class="field"><label class="fl">组织 ID(可选，多组织账号指定)</label><input id="pl-org" spellcheck="false"></div>
        <div class="field"><label class="fl">备注名(可选)</label><input id="pl-name" placeholder="例如:主号"></div>
      </div>
      <button class="btn primary" id="btn-pl" onclick="doPasswordLogin(this)">登录并加入账号池</button>
      <div id="pl-result" class="hint" style="margin-top:12px"></div>
    </div>
  </div>

  <div class="tabc" id="t-code">
    <div class="section">
      <h3>邮箱验证码登录</h3>
      <div class="hint">发送验证码到 Capy 账号邮箱，再在下方填写验证码完成登录。</div>
      <div class="grid2" style="margin-top:12px">
        <div class="field"><label class="fl">邮箱</label><input id="cl-email" type="email" spellcheck="false" placeholder="you@example.com"></div>
        <div class="field"><label class="fl">组织 ID(可选)</label><input id="cl-org" spellcheck="false"></div>
        <div class="field"><label class="fl">备注名(可选)</label><input id="cl-name"></div>
      </div>
      <div class="row">
        <button class="btn primary" id="btn-code-send" onclick="doSendCode(this)">发送验证码</button>
        <span class="hint" id="code-status"></span>
      </div>
      <div class="row" style="margin-top:12px">
        <input id="cl-code" style="max-width:240px" placeholder="6 位验证码" spellcheck="false">
        <button class="btn" id="btn-code-verify" onclick="doVerifyCode(this)" disabled>验证并加入账号池</button>
      </div>
    </div>
  </div>

  <div class="tabc" id="t-cookie">
    <div class="section">
      <h3>粘贴 Cookie 登录(无头/服务器适用)</h3>
      <div class="hint">
        第一框粘贴发往 <code>clerk.capy.ai</code> 请求的完整 Cookie 请求头（必须包含 <code>__client</code>）；
        第二框粘贴 <code>__session</code> 的值或 Clerk session id（若 Cookie 里没有，插件会自动调用 Clerk 接口发现 active 会话）。
        支持 Cookie-Editor JSON 导出。
      </div>
      <div class="field" style="margin-top:12px"><label class="fl">Clerk Cookie(包含 __client)</label>
        <textarea id="ck-clerk" placeholder="__client=eyJ...; __client_uat=..."></textarea></div>
      <div class="field"><label class="fl">__session 值 / Clerk session id(可留空)</label>
        <input id="ck-session" class="mono" placeholder="eyJ... 或 sess_..."></div>
      <div class="grid2">
        <div class="field"><label class="fl">组织 ID(可选)</label><input id="ck-org"></div>
        <div class="field"><label class="fl">备注名(可选)</label><input id="ck-name"></div>
      </div>
      <button class="btn primary" id="btn-ck" onclick="doCookieLogin(this)">Cookie 登录</button>
    </div>
  </div>

  <div class="tabc" id="t-paste">
    <div class="section">
      <h3>粘贴/上传 Capy2API 账号 JSON</h3>
      <div class="drop" id="drop">
        <div style="font-size:30px">📁</div>
        <div style="margin-top:6px">点击选择或拖拽 .json 文件到此处</div>
        <div class="hint" style="margin-top:4px">支持本网关导出的账号文件（单个对象或数组）</div>
      </div>
      <input type="file" id="file" accept=".json,application/json" multiple hidden>
      <div id="file-list" class="hint" style="margin-top:10px"></div>
      <div class="row" style="margin-top:12px">
        <button class="btn primary" id="btn-upload" disabled onclick="doUpload()">开始导入</button>
        <button class="btn" onclick="clearFiles()">清空选择</button>
      </div>
      <div class="field" style="margin-top:16px"><label class="fl">或者直接粘贴 JSON</label>
        <textarea id="paste-body" placeholder='{"type":"capy2api-account","clientJwt":"...","sessionId":"...","orgId":"..."}'></textarea></div>
      <button class="btn primary" onclick="doPaste()">导入粘贴内容</button>
    </div>
  </div>

  <div class="tabc" id="t-local">
    <div class="section">
      <h3>从本机 Capy 客户端导入(仅 Windows)</h3>
      <div class="hint">读取本机 <code>%APPDATA%\\Capy</code> 下已登录的会话凭据（DPAPI + AES-256-GCM），只读，不启动桌面端。
        Linux / macOS 服务器请用邮箱密码、验证码或 Cookie 登录。</div>
      <div class="row" style="margin-top:12px">
        <button class="btn primary" id="btn-local" onclick="doLocalImport(this)">读取本机登录态</button>
        <input id="local-name" style="max-width:220px" placeholder="备注名(可选)">
      </div>
    </div>
  </div>
</section>

<section class="page" id="p-usage">
  <h2>用量统计</h2>
  <div id="u-health"></div>
  <div class="section">
    <div class="row" style="justify-content:space-between;gap:12px">
      <div class="u-range" id="u-range">
        <button class="btn sm active" data-range="today" onclick="setUsageRange('today')">今日</button>
        <button class="btn sm" data-range="7d" onclick="setUsageRange('7d')">近 7 天</button>
        <button class="btn sm" data-range="30d" onclick="setUsageRange('30d')">近 30 天</button>
        <button class="btn sm" data-range="90d" onclick="setUsageRange('90d')">近 90 天</button>
        <button class="btn sm" data-range="all" onclick="setUsageRange('all')">全部</button>
      </div>
      <div class="row">
        <button class="btn sm" onclick="loadUsage()">刷新</button>
        <button class="btn sm" onclick="rebuildUsage()">按日志重建今日</button>
      </div>
    </div>
    <div class="hint" style="margin-top:8px" id="u-hint"></div>
  </div>
  <div class="cards" id="u-cards"></div>
  <div class="section">
    <h3>用量趋势 <span class="sp u-metric" id="u-metric">
      <button class="btn sm active" data-metric="requests" onclick="setUsageMetric('requests')">请求</button>
      <button class="btn sm" data-metric="tokens" onclick="setUsageMetric('tokens')">Token</button>
    </span></h3>
    <div id="u-chart"></div>
    <div class="hint" id="u-chart-hint"></div>
  </div>
  <div class="section">
    <h3>按账号</h3>
    <div class="tw"><table>
      <thead><tr><th>账号</th><th>状态</th><th>请求</th><th>输入 Token</th><th>输出 Token</th><th>缓存命中</th><th>首字 / 延迟</th><th>累计 Token</th></tr></thead>
      <tbody id="u-acc-body"><tr><td colspan="8" class="empty">加载中…</td></tr></tbody>
    </table></div>
  </div>
  <div class="grid2">
    <div class="section">
      <h3>按模型</h3>
      <div class="tw"><table>
        <thead><tr><th>模型</th><th>请求</th><th>Token</th><th>缓存命中</th><th>首字 / 延迟</th><th>输出速度</th></tr></thead>
        <tbody id="u-model-body"><tr><td colspan="6" class="empty">加载中…</td></tr></tbody>
      </table></div>
    </div>
    <div class="section">
      <h3>按 API Key</h3>
      <div class="tw"><table>
        <thead><tr><th>Key</th><th>请求</th><th>Token</th><th>缓存命中</th></tr></thead>
        <tbody id="u-key-body"><tr><td colspan="4" class="empty">加载中…</td></tr></tbody>
      </table></div>
    </div>
  </div>
</section>

<section class="page" id="p-proxies">
  <h2>代理池</h2>
  <div class="section">
    <h3>添加代理</h3>
    <div class="hint" style="margin-bottom:12px">
      支持 <code>http://</code>、<code>https://</code>、<code>socks5://</code>、<code>socks5h://</code>，
      认证写在 URL 里（<code>http://user:pass@host:port</code>）。<b>URL#pool</b> 或 <b>pool+URL</b> 表示轮换代理池条目。
    </div>
    <div class="row">
      <input id="p-new" class="mono" placeholder="http://user:pass@host:port" style="flex:1;min-width:260px">
      <button class="btn primary" id="p-add" onclick="addProxy()">添加</button>
    </div>
    <div class="field" style="margin-top:12px"><label class="fl">批量添加(一行一个，支持注释)</label>
      <textarea id="p-bulk" placeholder="http://127.0.0.1:7890&#10;socks5://user:pass@127.0.0.1:1080&#10;http://127.0.0.1:7891#pool"></textarea></div>
    <div class="row">
      <button class="btn primary" id="p-bulk-add" onclick="bulkAddProxies()">批量导入</button>
      <span class="hint" id="p-add-status"></span>
    </div>
  </div>
  <div class="section">
    <h3>代理列表 <span class="sp">
      <button class="btn sm" onclick="setAllProxiesSelected(true)">全选</button>
      <button class="btn sm" onclick="setAllProxiesSelected(false)">取消全选</button>
      <button class="btn sm" id="p-test-selected" onclick="testSelectedProxies()" disabled>测试选中</button>
      <button class="btn sm" id="p-enable-selected" onclick="setSelectedProxiesEnabled(true)" disabled>启用选中</button>
      <button class="btn sm" id="p-disable-selected" onclick="setSelectedProxiesEnabled(false)" disabled>停用选中</button>
      <button class="btn sm danger" id="p-delete-selected" onclick="deleteSelectedProxies()" disabled>删除选中</button>
      <button class="btn sm" onclick="loadProxies()">刷新</button>
    </span></h3>
    <div class="hint" id="p-summary" style="margin-bottom:8px"></div>
    <div class="hint" id="p-bulk-bar" style="margin-bottom:8px"></div>
    <div class="tw"><table>
      <thead><tr><th style="width:34px"><input type="checkbox" id="p-all" onchange="setAllProxiesSelected(this.checked)"></th>
        <th>地址</th><th>类型</th><th>状态</th><th>健康</th><th>绑定账号</th><th>最近测试</th><th>操作</th></tr></thead>
      <tbody id="p-body"><tr><td colspan="8" class="empty">加载中…</td></tr></tbody>
    </table></div>
  </div>
</section>

<section class="page" id="p-keys">
  <h2>API Key</h2>
  <div class="section">
    <h3>新建对外 Key</h3>
    <div class="hint" style="margin-bottom:12px">
      这些 Key 是给你的客户端用的，与 Capy 账号无关。留空「自定义」会自动生成 <code>sk-capy-…</code>。
      每把 Key 可单独限制 Token 配额 / 配额有效期 / 模型白名单；0 或留空表示不限。
      下游可用 <code>GET /v1/usage</code>（Authorization: Bearer 该 Key）自查已用与剩余额度。
    </div>
    <div class="grid2">
      <div class="field"><label class="fl">备注名(可选)</label><input id="k-name" placeholder="例如:我的笔记本"></div>
      <div class="field"><label class="fl">自定义 Key(可选)</label><input id="k-val" class="mono" placeholder="留空则随机生成"></div>
      <div class="field"><label class="fl">Token 配额(0 = 不限)</label><input type="number" id="k-quota-tokens" min="0" step="1" value="0"></div>
      <div class="field"><label class="fl">有效期(可选)</label><input type="datetime-local" id="k-expires"></div>
      <div class="field"><label class="fl">模型白名单(逗号分隔，留空 = 不限)</label><input id="k-models" placeholder="deepseek/deepseek-v4.1-flash-ads"></div>
    </div>
    <button class="btn primary" onclick="createKey()">创建</button>
  </div>
  <div class="section">
    <h3>已有 Key <span class="sp"><button class="btn sm" onclick="loadKeys()">刷新</button></span></h3>
    <div id="key-warn"></div>
    <div class="tw"><table>
      <thead><tr><th>备注名</th><th>Key</th><th>状态</th><th>Token 额度</th><th>缓存命中</th><th>模型白名单</th><th>到期</th><th>最近使用</th><th>操作</th></tr></thead>
      <tbody id="key-body"><tr><td colspan="9" class="empty">加载中…</td></tr></tbody>
    </table></div>
  </div>
</section>

<section class="page" id="p-models">
  <h2>模型</h2>
  <div class="section">
    <h3>上游可用模型 <span class="sp"><button class="btn sm" onclick="loadModels()">拉取</button></span></h3>
    <div class="hint" style="margin-bottom:10px">通过账号池实时向 Capy 查询；结果与 <code>/v1/models</code> 一致。</div>
    <div class="tw"><table>
      <thead><tr><th>模型 ID</th><th>名称</th><th>提供方</th><th>上下文</th><th>免费</th><th>操作</th></tr></thead>
      <tbody id="model-body"><tr><td colspan="6" class="empty">点击「拉取」查询</td></tr></tbody>
    </table></div>
  </div>
</section>

<section class="page" id="p-selftest">
  <h2>API 连通测试</h2>
  <div class="section">
    <h3>测试参数 <span class="sp">
      <button class="btn sm" onclick="loadSelftest(true)">重置默认</button>
      <button class="btn primary sm" id="st-run" onclick="runSelftest()">开始测试</button>
    </span></h3>
    <div class="hint" style="margin-bottom:12px">
      向本代理自己发一次真实请求，走完整链路：<code>API Key 鉴权 → 账号池选号 → Capy 上游 → 协议适配</code>。
    </div>
    <div class="field"><label class="fl">模型</label>
      <div class="row" style="gap:8px">
        <select id="st-model" style="flex:1;min-width:220px"><option value="">— 点击右侧「刷新模型」拉取 —</option></select>
        <button class="btn sm" onclick="loadSelftestModels()">刷新模型</button>
      </div>
    </div>
    <div class="field"><label class="fl">测试消息</label>
      <textarea id="st-msg" style="min-height:78px"></textarea>
      <div class="hint" style="margin-top:5px">默认：<code id="st-msg-default"></code> · <a href="#" onclick="resetSelftestMsg();return false">恢复默认</a></div>
    </div>
    <div class="grid2">
      <div class="field"><label class="fl">使用的 API Key</label>
        <select id="st-key"><option value="">(自动取第一个)</option></select>
        <div class="hint" style="margin-top:5px" id="st-key-note"></div>
      </div>
      <div class="field"><label class="fl">max_tokens(0 = 不限)</label><input type="number" id="st-max" min="0" max="128000" step="1"></div>
    </div>
    <div class="grid2">
      <div class="field"><label class="chk"><input type="checkbox" id="st-stream"> 流式(stream=true，验证 SSE 链路)</label></div>
      <div class="field"><label class="fl">超时(毫秒)</label><input type="number" id="st-timeout" min="5000" max="600000" step="1000"></div>
    </div>
    <div class="hint" id="st-loopback" style="margin-bottom:4px"></div>
  </div>
  <div class="section">
    <h3>测试结果 <span class="sp"><button class="btn primary sm" id="st-run2" onclick="runSelftest()">开始测试</button></span></h3>
    <div id="st-verdict"></div>
    <dl class="kv" id="st-info"></dl>
    <div id="st-answer"></div>
  </div>
</section>

<section class="page" id="p-logs">
  <h2>请求日志</h2>
  <div class="section">
    <h3>最近请求 <span class="sp">
      <button class="btn sm" onclick="loadLogs()">刷新</button>
      <button class="btn sm" id="btn-auto" onclick="toggleAuto()">开启自动刷新</button>
      <button class="btn sm" onclick="showHistoryLogs()">落盘日志</button>
      <button class="btn sm danger" onclick="clearLogs()">清空内存</button>
    </span></h3>
    <div class="hint" style="margin-bottom:10px">本页优先显示内存环(最多 500 条)，并自动合并当天 <code>data/logs/requests-YYYY-MM-DD.jsonl</code>(保留 30 天)。</div>
    <div class="tw"><table>
      <thead><tr><th>时间</th><th>状态</th><th>路径</th><th>模型</th><th>账号</th><th>Key</th>
        <th>Tokens</th><th>缓存/首字</th><th>耗时</th><th>错误</th></tr></thead>
      <tbody id="log-body"><tr><td colspan="10" class="empty">加载中…</td></tr></tbody>
    </table></div>
  </div>
</section>

<section class="page" id="p-settings">
  <h2>设置</h2>
  <div class="grid2">
    <div class="section">
      <h3>账号池策略</h3>
      <div class="field"><label class="fl">选号策略</label>
        <select id="s-strategy">
          <option value="round_robin">轮询 — 依次使用每个账号，负载最均衡</option>
          <option value="fill">填充 — 用满一个再换下一个</option>
          <option value="random">随机 — 每次随机挑一个</option>
        </select></div>
      <div class="field"><label class="fl">默认冷却时长(分钟)</label>
        <input type="number" id="s-cooldown" min="1" max="10080">
        <div class="hint" style="margin-top:5px">上游返回 429 且未给出 Retry-After 时，账号暂停这么久。</div></div>
      <div class="field"><label class="fl">会话粘性(保护上游前缀缓存)</label>
        <label class="chk"><input type="checkbox" id="s-sticky"> 同一段对话固定到同一个账号</label>
        <input type="number" id="s-sticky-ttl" min="1" max="1440" placeholder="有效期(分钟)">
        <div class="hint" style="margin-top:5px">带 <code>prompt_cache_key</code> / <code>X-Session-Id</code> 的请求按会话固定选号；没有显式标识时用 system + 首条 user 的哈希兜底。</div></div>
      <button class="btn primary" onclick="saveSettings()">保存</button>
    </div>
    <div class="section">
      <h3>后台密码</h3>
      <div class="hint" id="pw-src" style="margin-bottom:12px"></div>
      <div class="field"><label class="fl">新密码(至少 6 位)</label><input type="password" id="s-pw1"></div>
      <div class="field"><label class="fl">再次输入</label><input type="password" id="s-pw2"></div>
      <button class="btn primary" onclick="changePassword()">修改密码</button>
      <div class="hint" style="margin-top:10px">修改后所有登录会话立即失效，需要重新登录。</div>
    </div>
  </div>
  <div class="section">
    <h3>运行时信息</h3>
    <dl class="kv" id="s-env"></dl>
    <div class="hint" style="margin-top:10px">
      账号凭证与 Key 保存在 <code id="s-datadir">data/store.json</code>（目录 0700 / 文件 0600）。
      该文件等同于你的 Capy 账号凭据，请勿分享或提交到代码仓库。<br>
      后台默认监听所有网卡，公网暴露时务必设置强密码，并优先用反向代理加上 HTTPS。
    </div>
  </div>
</section>

</main></div>
<div class="mask" id="mask"><div class="modal">
  <h3 id="m-title">提示</h3>
  <div id="m-body"></div>
  <div class="row" style="margin-top:16px;justify-content:flex-end">
    <button class="btn" onclick="closeModal()">取消</button>
    <button class="btn primary" id="m-ok">确定</button>
  </div>
</div></div>
<script>
${THEME_JS}
function toast(msg, kind){
  var box=document.getElementById('toast');
  var d=document.createElement('div');
  d.className='tt '+(kind||'info');d.textContent=msg;box.appendChild(d);
  setTimeout(function(){d.remove()}, kind==='err'?6500:3200);
}
async function api(path, body){
  var opt={headers:{'Content-Type':'application/json'}};
  if(body!==undefined){opt.method='POST';opt.body=JSON.stringify(body)}
  var r=await fetch('/admin/api/'+path,opt);
  if(r.status===401){location.href='/admin/login';throw new Error('未登录')}
  var j=await r.json().catch(function(){return {ok:false,error:'响应不是 JSON'}});
  if(!j.ok) throw new Error(j.error||('HTTP '+r.status));
  return j.data;
}
function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g,function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]});
}
function num(n){return Number(n||0).toLocaleString('zh-CN')}
function ts(v){
  if(!v) return '—';
  var d=new Date(v); if(isNaN(d)) return '—';
  var p=function(x){return String(x).padStart(2,'0')};
  return p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());
}
function rel(v){
  if(!v) return '—';
  var diff=Date.now()-new Date(v).getTime();
  if(diff<0) return ts(v);
  if(diff<60000) return '刚刚';
  if(diff<3600000) return Math.floor(diff/60000)+' 分钟前';
  if(diff<86400000) return Math.floor(diff/3600000)+' 小时前';
  return Math.floor(diff/86400000)+' 天前';
}
function fmtCompact(n){
  n=Number(n)||0;
  if(Math.abs(n)>=1e9) return (n/1e9).toFixed(2)+'B';
  if(Math.abs(n)>=1e6) return (n/1e6).toFixed(2)+'M';
  if(Math.abs(n)>=1e3) return (n/1e3).toFixed(1)+'k';
  return String(Math.round(n));
}
function fmtMoney(v){
  if(v===null||v===undefined) return '—';
  var n=Number(v); if(!isFinite(n)) return '—';
  return (n>=100?n.toFixed(2):n.toFixed(4)).replace(/\\.?0+$/,'');
}
function fmtPct(v){return v===null||v===undefined?'—':(Number(v)*100).toFixed(1)+'%'}
function fmtMs(v){return v===null||v===undefined?'—':Math.round(Number(v))+'ms'}
function fmtUptime(ms){
  var s=Math.floor(ms/1000), d=Math.floor(s/86400), h=Math.floor(s%86400/3600), m=Math.floor(s%3600/60);
  if(d) return d+' 天 '+h+' 小时';
  if(h) return h+' 小时 '+m+' 分';
  return m+' 分钟';
}
function copy(text){
  var done=function(){toast('已复制到剪贴板','ok')};
  if(navigator.clipboard&&window.isSecureContext) return navigator.clipboard.writeText(text).then(done);
  var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);
  t.select();document.execCommand('copy');t.remove();done();
}
var modalOk=null;
function openModal(title, html, onOk){
  document.getElementById('m-title').textContent=title;
  document.getElementById('m-body').innerHTML=html;
  document.getElementById('m-ok').textContent='确定';
  modalOk=onOk;document.getElementById('mask').classList.add('on');
  var f=document.querySelector('#m-body input');if(f)f.focus();
}
function closeModal(){document.getElementById('mask').classList.remove('on');modalOk=null}
document.getElementById('m-ok').addEventListener('click',function(){
  if(modalOk){var fn=modalOk;fn()} else closeModal();
});
document.getElementById('mask').addEventListener('click',function(e){if(e.target===this)closeModal()});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape')closeModal();
  if(e.key==='Enter'&&document.getElementById('mask').classList.contains('on')&&modalOk){modalOk()}
});
function confirmDanger(title, text, onOk){
  openModal(title,'<div class="hint" style="font-size:13px;line-height:1.7">'+text+'</div>',onOk);
}

var LOADERS={dash:loadDash,accounts:loadAccounts,usage:loadUsage,proxies:loadProxies,keys:loadKeys,logs:loadLogs,settings:loadSettings,models:null,import:null,selftest:loadSelftest};
function go(name){
  document.querySelectorAll('.nav-item').forEach(function(n){n.classList.toggle('active',n.dataset.page===name)});
  document.querySelectorAll('.page').forEach(function(p){p.classList.toggle('active',p.id==='p-'+name)});
  location.hash=name;
  if(LOADERS[name]) LOADERS[name]();
}
function goImport(tabId){
  go('import');
  var tab=document.querySelector('.tab[data-tab="'+(tabId||'t-file')+'"]');
  if(tab) tab.click();
}
document.querySelectorAll('.nav-item').forEach(function(n){
  n.addEventListener('click',function(){go(n.dataset.page)});
});
document.querySelectorAll('.tab').forEach(function(t){
  t.addEventListener('click',function(){
    var wrap=t.parentElement;
    wrap.querySelectorAll('.tab').forEach(function(x){x.classList.remove('active')});
    t.classList.add('active');
    wrap.parentElement.querySelectorAll('.tabc').forEach(function(c){
      c.classList.toggle('active',c.id===t.dataset.tab)});
  });
});
async function logout(){
  try{await api('logout',{})}catch(e){}
  location.href='/admin/login';
}
function busy(btn, fn){
  var old=btn?btn.textContent:'';
  if(btn){btn.disabled=true;btn.textContent='…'}
  try{return Promise.resolve(fn())}finally{if(btn){btn.disabled=false;btn.textContent=old}}
}

async function loadDash(){
  try{
    var d=await api('overview');
    var p=d.pool;
    var cards=[
      ['账号总数',p.total,''],['可用',p.active,'green'],['冷却中',p.cooldown,'amber'],
      ['已失效',p.expired,'red'],['已停用',p.disabled,''],
      ['今日请求',p.reqToday,'blue'],['累计请求',p.reqTotal,''],
      ['API Key',d.keyCount,'blue'],['无头设备','','']
    ];
    document.getElementById('dash-cards').innerHTML=cards.slice(0,8).map(function(c){
      return '<div class="card"><div class="num '+c[2]+'">'+num(c[1])+'</div><div class="label">'+c[0]+'</div></div>';
    }).join('');
    var rows=[
      ['Base URL','<code>'+esc(d.baseUrl)+'</code>'],
      ['监听地址','<code>'+esc(d.host)+':'+d.port+'</code>'],
      ['鉴权',d.authDisabled?'<span class="st expired">未设置 Key(任何人可调用)</span>':'<span class="st active">已启用</span>'],
      ['账号设备',num(d.accountsWithDevice)+' / '+num(p.total)+' 已绑定设备'],
      ['API Key 账号',num(d.accountsWithApiKey)+' / '+num(p.total)],
      ['Realtime 流','<span class="st '+(d.realtime?'active':'disabled')+'">'+(d.realtime?'启用':'关闭')+'</span>'],
      ['线程复用','<span class="st '+(d.threadReuse?'active':'disabled')+'">'+(d.threadReuse?'启用':'关闭')+'</span>'],
      ['设备机器工具','<code>'+esc(d.machineTools)+'</code>'],
      ['原生工具',(d.nativeTools?'<span class="st active">允许(无 tools 时)</span>':'<span class="st disabled">默认禁用</span>')],
      ['会话粘性', d.sticky.enabled
        ? '<span class="st active">已启用</span> · 有效期 '+d.sticky.ttlMinutes+' 分钟 · 当前绑定 '+d.sticky.size+' 段会话 · 命中 '+d.sticky.hits+' / 未命中 '+d.sticky.misses
        : '<span class="hint">未启用(设置页可开启)</span>'],
      ['代理池', d.proxies.total+' 个(启用 '+d.proxies.enabled+' / 健康 '+d.proxies.healthy+')'],
      ['数据目录','<code>'+esc(d.dataDir)+'</code>'],
      ['已运行',fmtUptime(d.uptimeMs)]
    ];
    if(d.nextRecoverText) rows.push(['最近恢复','约 '+esc(d.nextRecoverText)+'后有账号解除冷却']);
    document.getElementById('dash-info').innerHTML=rows.map(function(r){
      return '<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>'}).join('');
    document.getElementById('dash-curl').textContent=
      'curl '+d.baseUrl+'/chat/completions \\\\\\n'+'  -H "Authorization: Bearer <你的 API Key>" \\\\\\n'+'  -H "Content-Type: application/json" \\\\\\n'+'  -d \\'{"model":"<模型 ID>","messages":[{"role":"user","content":"你好"}]}\\'';
    document.getElementById('foot').innerHTML='账号 '+p.active+'/'+p.total+' 可用 · 已运行 '+fmtUptime(d.uptimeMs);
  }catch(e){toast('加载概览失败: '+e.message,'err')}
}

// ---------- accounts ----------
var ST_TEXT={active:'可用',cooldown:'冷却中',expired:'已失效',disabled:'已停用'};
function balCell(a){
  var b=a.balance;
  if(!b) return '<span class="hint">未查询</span>';
  if(b.error&&(b.available===null||b.available===undefined)) return '<span style="color:var(--amber)" title="'+esc(b.error)+'">查询失败</span>';
  if(b.unlimited) return '<span style="color:var(--green)">无限</span>';
  return '<div style="font-weight:600">'+(b.currency==='USD'?'$':'')+fmtMoney(b.available)+'</div>'+
    '<div class="hint" style="font-size:11px">'+rel(b.at)+(b.error?' · <span style="color:var(--red)">刷新失败</span>':'')+'</div>';
}
function deviceCell(a){
  if(!a.hasDevice) return '<span class="hint">未绑定</span>';
  return '<div class="mono" style="font-size:11px">'+esc(a.deviceId.slice(0,18))+'…</div>'+
    '<div class="hint" style="font-size:11px">'+(a.deviceOnline?'<span style="color:var(--green)">在线</span>':'未连接')+'</div>';
}
function proxyCell(a){
  var mode=a.proxyMode||'direct';
  if(mode==='direct') return '<span class="hint">直连</span>';
  if(mode==='auto') return '<span class="st active">自动分配</span>';
  if(mode==='rotate') return '<span class="st active">轮询</span>';
  if(mode==='bind') return '<div>固定</div><div class="hint">'+esc(a.proxyAddress||'已删除')+'</div>';
  return '<span class="hint">'+esc(mode)+'</span>';
}
var ACC_CACHE=[], ACC_SEL={}, ACC_BUSY=false;
function accountToggle(id,v){ACC_SEL[id]=v;updateAccountBulk()}
function updateAccountBulk(){
  var ids=ACC_CACHE.filter(function(a){return ACC_SEL[a.id]}).map(function(a){return a.id});
  var all=document.getElementById('acc-all');
  if(all){all.checked=ACC_CACHE.length>0&&ids.length===ACC_CACHE.length;all.indeterminate=ids.length>0&&ids.length<ACC_CACHE.length}
  var bar=document.getElementById('acc-bulk-bar');
  if(bar) bar.textContent=ids.length?('已选 '+ids.length+' / 共 '+ACC_CACHE.length+' 个账号'):'';
  ['acc-enable-selected','acc-disable-selected','acc-reset-selected','acc-delete-selected'].forEach(function(id){
    var b=document.getElementById(id);if(b)b.disabled=ACC_BUSY||ids.length===0;
  });
}
function setAllAccountsSelected(v){
  if(ACC_BUSY) return;
  ACC_CACHE.forEach(function(a){ACC_SEL[a.id]=v});
  document.querySelectorAll('#acc-body input[data-accid]').forEach(function(cb){cb.checked=v});
  updateAccountBulk();
}
async function loadAccounts(){
  var tb=document.getElementById('acc-body');
  try{
    var list=await api('accounts');
    ACC_CACHE=list;
    var live={};list.forEach(function(a){live[a.id]=true});
    Object.keys(ACC_SEL).forEach(function(id){if(!live[id])delete ACC_SEL[id]});
    if(!list.length){
      tb.innerHTML='<tr><td colspan="12" class="empty">账号池是空的 —— <button class="btn sm primary" onclick="go(&quot;import&quot;)">添加账号</button></td></tr>';
      updateAccountBulk();return;
    }
    tb.innerHTML=list.map(function(a){
      var st=a.status||'active';
      var note=a.status==='cooldown'&&a.cooldownUntil
        ? '冷却至 '+ts(a.cooldownUntil)+(a.lastReason?' · '+esc(a.lastReason):'')
        : esc(a.lastReason||'');
      if(a.sessionOk===false) note += (note?' · ':'')+'<span style="color:var(--red)" title="'+esc(a.sessionError||'')+'">会话异常: '+esc(String(a.sessionError||'').slice(0,60))+'</span>';
      return '<tr>'+
        '<td><input type="checkbox" data-accid="'+esc(a.id)+'" '+(ACC_SEL[a.id]?'checked':'')+' onchange="accountToggle(\\''+a.id+'\\',this.checked)"></td>'+
        '<td><div style="font-weight:600">'+esc(a.name)+'</div>'+
          '<div class="mono" style="color:var(--text3)">'+esc(a.email||a.uid||'')+'</div>'+
          (a.hasApiKey?'<div class="hint" style="font-size:11px">key '+esc(a.apiKeyPreview)+'</div>':'')+'</td>'+
        '<td><span class="st '+st+'">'+(ST_TEXT[st]||st)+'</span>'+
          (a.inFlight>0?'<div class="hint" style="font-size:11px">处理中 '+a.inFlight+'</div>':'')+
          (a.sessionOk===false?'<div class="hint" style="font-size:11px;color:var(--red)" title="'+esc(a.sessionError||'')+'">会话异常</div>':'')+
          '</td>'+
        '<td>'+balCell(a)+' <button class="btn sm" onclick="refreshBalance(\\''+a.id+'\\',this)">查</button></td>'+
        '<td>'+deviceCell(a)+' <button class="btn sm" onclick="connectDevice(\\''+a.id+'\\',this)">连接</button></td>'+
        '<td>'+proxyCell(a)+'</td>'+
        '<td>'+num(a.stats.reqToday)+(a.stats.failToday?' <span style="color:var(--red)">('+a.stats.failToday+' 失败)</span>':'')+'</td>'+
        '<td>'+num(a.stats.reqTotal)+'</td>'+
        '<td>'+num(a.stats.tokensInToday)+' / '+num(a.stats.tokensOutToday)+'</td>'+
        '<td>'+rel(a.lastUsed)+'</td>'+
        '<td class="hint" style="max-width:200px">'+note+'</td>'+
        '<td><div class="acts">'+
          '<button class="btn sm" onclick="testAcc(\\''+a.id+'\\',this)">探测</button>'+
          '<button class="btn sm" onclick="refreshAcc(\\''+a.id+'\\',this)">刷新</button>'+
          '<button class="btn sm" onclick="renameAcc(\\''+a.id+'\\',\\''+esc(a.name).replace(/'/g,'')+'\\')">改名</button>'+
          '<button class="btn sm" onclick="toggleAcc(\\''+a.id+'\\','+(st==='disabled'?'true':'false')+')">'+(st==='disabled'?'启用':'停用')+'</button>'+
          '<button class="btn sm" onclick="editAccountProxy(\\''+a.id+'\\')">代理</button>'+
          '<button class="btn sm" onclick="resetAcc(\\''+a.id+'\\')">清计数</button>'+
          '<button class="btn sm danger" onclick="clearThreadsAcc(\\''+a.id+'\\',this)">清线程</button>'+
          '<button class="btn sm" onclick="location.href=\\'/admin/api/accounts/export?id='+a.id+'\\'">导出</button>'+
          '<button class="btn sm danger" onclick="delAcc(\\''+a.id+'\\',\\''+esc(a.name).replace(/'/g,'')+'\\')">删除</button>'+
        '</div></td></tr>';
    }).join('');
    updateAccountBulk();
  }catch(e){
    tb.innerHTML='<tr><td colspan="12" class="empty">加载失败: '+esc(e.message)+'</td></tr>';
  }
}
function refreshBalance(id,btn){
  busy(btn,async function(){
    try{
      var d=await api('accounts/balance',{id:id,force:true});
      var b=d&&d.balance;
      if(b&&b.error&&(b.available===null||b.available===undefined)) toast('余额查询失败:'+b.error,'err');
      else toast('余额已刷新','ok');
      loadAccounts();
    }catch(e){toast('余额查询失败: '+e.message,'err')}
  });
}
function refreshAllBalances(btn){
  busy(btn,async function(){
    try{
      var d=await api('accounts/balance-all',{force:true});
      toast('余额刷新完成:成功 '+d.ok+' / 失败 '+d.failed, d.failed?'err':'ok');
      loadAccounts();
    }catch(e){toast('批量刷新余额失败: '+e.message,'err')}
  });
}
function connectDevice(id,btn){
  busy(btn,async function(){
    try{
      var d=await api('accounts/device',{id:id});
      toast('设备已连接: '+(d.name||d.id)+' · '+d.ms+'ms','ok');
    }catch(e){toast('设备连接失败: '+e.message,'err')}
    loadAccounts();
  });
}
function testAcc(id,btn){
  busy(btn,async function(){
    try{
      var d=await api('accounts/test',{id:id});
      toast('探测成功 · '+(d.models||0)+' 个模型 · '+d.ms+'ms','ok');
    }catch(e){toast('探测失败: '+e.message,'err')}
    loadAccounts();
  });
}
function refreshAcc(id,btn){
  busy(btn,async function(){
    try{await api('accounts/refresh',{id:id});toast('已刷新 API Key','ok')}
    catch(e){toast('刷新失败: '+e.message,'err')}
    loadAccounts();
  });
}
function renameAcc(id,name){
  openModal('重命名账号','<div class="field"><label class="fl">新名称</label><input id="mi" value="'+esc(name)+'"></div>',
    async function(){
      var v=document.getElementById('mi').value.trim();closeModal();
      if(!v) return;
      try{await api('accounts/rename',{id:id,name:v});toast('已重命名','ok');loadAccounts()}
      catch(e){toast(e.message,'err')}
    });
}
async function toggleAcc(id,enable){
  try{await api('accounts/enable',{id:id,enabled:enable});toast(enable?'已启用':'已停用','ok');loadAccounts()}
  catch(e){toast(e.message,'err')}
}
function resetAcc(id){
  openModal('清空统计','<div class="field"><label class="fl">范围</label>'+
    '<select id="mi"><option value="today">仅今日</option><option value="all">全部(累计也清零)</option></select></div>',
    async function(){
      var v=document.getElementById('mi').value;closeModal();
      try{await api('accounts/reset',{id:id,scope:v});toast('统计已清空','ok');loadAccounts()}
      catch(e){toast(e.message,'err')}
    });
}
function delAcc(id,name){
  confirmDanger('删除账号','确定删除 <b>'+esc(name)+'</b> 吗？该凭证会从池中移除，正在使用它的请求会转到其它账号。此操作不可撤销。',
    async function(){
      closeModal();
      try{await api('accounts/delete',{id:id});toast('已删除','ok');loadAccounts()}
      catch(e){toast(e.message,'err')}
    });
}
function clearThreadsAcc(id,btn){
  var acc=(ACC_CACHE||[]).filter(function(a){return a.id===id})[0];
  var name=acc?acc.name:id;
  confirmDanger('清除上游线程','确定清除账号 <b>'+esc(name)+'</b> 在 Capy 上游的<b>所有线程</b>吗？'+
    '该操作会调用 Capy 删除接口并同时清理本地绑定与工作区，正在进行的对话会中断。此操作不可撤销。',
    function(){
      closeModal();
      busy(btn,async function(){
        try{
          var d=await api('accounts/threads/clear',{id:id});
          var msg='已清除 '+d.deleted+' 个上游线程';
          if(d.failed&&d.failed.length) msg+='，失败 '+d.failed.length+' 个';
          toast(msg,d.failed&&d.failed.length?'err':'ok');
          loadAccounts();
        }catch(e){toast('清除线程失败: '+e.message,'err')}
      });
    });
}
function clearAllThreads(btn){
  confirmDanger('清除上游所有 Threads','<b style="color:var(--red)">危险操作</b>:将清除账号池中<b>所有账号</b>在 Capy 上游的全部线程，'+
    '并清理本地绑定与工作区，正在进行的对话会中断。确定继续？',
    function(){
      closeModal();
      busy(btn,async function(){
        try{
          var d=await api('accounts/threads/clear-all',{});
          var msg='已清除 '+d.deleted+' 个上游线程';
          if(d.failed) msg+='，失败 '+d.failed+' 个';
          if(d.errors&&d.errors.length) msg+='，'+d.errors.length+' 个账号出错';
          toast(msg,d.failed||(d.errors&&d.errors.length)?'err':'ok');
          loadAccounts();
        }catch(e){toast('清除线程失败: '+e.message,'err')}
      });
    });
}
function deleteAllAccounts(){
  confirmDanger('清空账号池','<b style="color:var(--red)">危险操作</b>:将删除池中<b>所有</b>账号凭证，删除后代理立刻无法工作。确定继续？',
    async function(){
      closeModal();
      try{var d=await api('accounts/delete-all',{});toast('已删除 '+d.removed+' 个账号','ok');loadAccounts()}
      catch(e){toast(e.message,'err')}
    });
}
async function setSelectedAccountsEnabled(enabled){
  if(ACC_BUSY) return;
  var ids=ACC_CACHE.filter(function(a){return ACC_SEL[a.id]}).map(function(a){return a.id});
  if(!ids.length) return toast('先勾选账号','err');
  ACC_BUSY=true;updateAccountBulk();
  try{
    var d=await api('accounts/enabled',{ids:ids,enabled:enabled});
    toast('已'+(enabled?'启用 ':'停用 ')+d.changed.length+' 个账号','ok');
    ids.forEach(function(id){delete ACC_SEL[id]});
    await loadAccounts();
  }catch(e){toast(e.message,'err')}
  finally{ACC_BUSY=false;updateAccountBulk()}
}
function resetSelectedAccounts(){
  if(ACC_BUSY) return;
  var ids=ACC_CACHE.filter(function(a){return ACC_SEL[a.id]}).map(function(a){return a.id});
  if(!ids.length) return toast('先勾选账号','err');
  openModal('清空选中账号的统计','<div class="field"><label class="fl">范围</label>'+
    '<select id="mrs"><option value="today">仅今日</option><option value="all">全部(累计也清零)</option></select></div>',
    async function(){
      var scope=document.getElementById('mrs').value;closeModal();
      ACC_BUSY=true;updateAccountBulk();
      try{
        var d=await api('accounts/reset-batch',{ids:ids,scope:scope});
        toast('已清空 '+d.changed.length+' 个账号的计数','ok');
        ids.forEach(function(id){delete ACC_SEL[id]});
        await loadAccounts();
      }catch(e){toast(e.message,'err')}
      finally{ACC_BUSY=false;updateAccountBulk()}
    });
}
function deleteSelectedAccounts(){
  if(ACC_BUSY) return;
  var ids=ACC_CACHE.filter(function(a){return ACC_SEL[a.id]}).map(function(a){return a.id});
  if(!ids.length) return toast('先勾选账号','err');
  confirmDanger('删除选中账号','将删除 <b>'+ids.length+'</b> 个账号，同时清除它们的用量记录。确定？',
    function(){closeModal();removeAccounts(ids)});
}
async function removeAccounts(ids){
  ACC_BUSY=true;updateAccountBulk();
  try{
    var d=await api('accounts/delete-batch',{ids:ids});
    toast('已删除 '+d.removed.length+' 个账号','ok');ids.forEach(function(id){delete ACC_SEL[id]});await loadAccounts();
  }catch(e){toast(e.message,'err')}
  finally{ACC_BUSY=false;updateAccountBulk()}
}
async function refreshAll(){
  toast('正在刷新所有账号…','info');
  try{
    var d=await api('accounts/refresh-all',{});
    toast('刷新完成:成功 '+d.success+'/'+d.total+(d.failed.length?' · 失败:'+d.failed.join('; '):''),d.failed.length?'err':'ok');
  }catch(e){toast(e.message,'err')}
  loadAccounts();
}
async function editAccountProxy(id){
  var a=ACC_CACHE.find(function(x){return x.id===id});
  if(!a) return;
  var d;
  try{ d=await api('proxies'); }catch(e){ toast('加载代理池失败: '+e.message,'err'); return; }
  var list=d.proxies||[];
  var opts=list.map(function(p){
    return '<option value="'+p.id+'"'+(a.proxyId===p.id?' selected':'')+'>'+esc(p.address)+(p.pool?' · 轮换池':'')+(p.enabled?'':' · 已停用')+'</option>';
  }).join('');
  var mode=a.proxyMode||'direct';
  openModal('账号代理绑定 · '+esc(a.name),
    '<div class="field"><label class="fl">代理模式</label>'+
      '<select id="ap-mode">'+
        '<option value="direct"'+(mode==='direct'?' selected':'')+'>直连(不使用代理)</option>'+
        '<option value="auto"'+(mode==='auto'?' selected':'')+'>自动分配(按账号稳定选一个，失败自动切换)</option>'+
        '<option value="rotate"'+(mode==='rotate'?' selected':'')+'>轮询(每次请求换一个代理)</option>'+
        '<option value="bind"'+(mode==='bind'?' selected':'')+'>固定代理</option>'+
      '</select></div>'+
    '<div class="field" id="ap-proxy-field" style="'+(mode==='bind'?'':'display:none')+'"><label class="fl">固定代理</label>'+
      '<select id="ap-proxy">'+(opts||'<option value="">(代理池为空)</option>')+'</select></div>'+
    '<div class="hint">WebSocket(设备隧道/realtime)也会使用同一代理。固定代理失败时不会自动切换，账号会暂时不可用；自动分配/轮询模式失败时会换下一个可用代理，且不会静默走直连。</div>',
    async function(){
      try{
        var mode2=document.getElementById('ap-mode').value;
        var pid=document.getElementById('ap-proxy').value;
        if(mode2==='bind'&&!pid) return toast('固定代理模式必须选择一个代理','err');
        await api('accounts/proxy',{id:id,mode:mode2,proxyId:mode2==='bind'?pid:''});
        closeModal();toast('代理绑定已保存','ok');loadAccounts();
      }catch(e){toast(e.message,'err')}
    });
  var sel=document.getElementById('ap-mode'), field=document.getElementById('ap-proxy-field');
  if(sel&&field) sel.addEventListener('change',function(){field.style.display=sel.value==='bind'?'':'none'});
}

// ---------- add account ----------
async function doPasswordLogin(btn){
  var email=document.getElementById('pl-email').value.trim();
  var password=document.getElementById('pl-pass').value;
  var box=document.getElementById('pl-result');
  if(!email||!password) return toast('邮箱和密码都要填','err');
  busy(btn,async function(){
    box.innerHTML='正在登录 Capy…';
    try{
      var d=await api('login/password',{email:email,password:password,
        orgId:document.getElementById('pl-org').value.trim()||undefined,
        name:document.getElementById('pl-name').value.trim()||undefined});
      box.innerHTML='✅ 登录成功: '+esc(d.account.name)+(d.updated?' (已更新)':'')+
        '<br>API Key: '+(d.account.hasApiKey?'<span style="color:var(--green)">已签发</span>':'未签发')+
        ' · 设备: '+(d.account.hasDevice?'<span style="color:var(--green)">已绑定</span>':'未绑定')+
        '<div class="row" style="margin-top:8px"><button class="btn sm" onclick="connectDevice(\\''+d.account.id+'\\',this)">连接无头设备</button>'+
        '<a class="btn sm" href="/admin/api/accounts/export?id='+d.account.id+'">下载账号 JSON</a></div>';
      toast('已加入账号池: '+d.account.name,'ok');
      document.getElementById('pl-pass').value='';
      loadAccounts();
    }catch(e){
      box.innerHTML='<span style="color:var(--red)">❌ 登录失败: '+esc(e.message)+'</span>';
      toast('登录失败: '+e.message,'err');
    }
  });
}
var emailLoginId='';
async function doSendCode(btn){
  var email=document.getElementById('cl-email').value.trim();
  if(!email) return toast('请输入邮箱','err');
  busy(btn,async function(){
    try{
      var d=await api('login/email-code/send',{email:email});
      emailLoginId=d.loginId;
      document.getElementById('code-status').textContent='验证码已发送(10 分钟内有效)';
      document.getElementById('btn-code-verify').disabled=false;
      toast('验证码已发送','ok');
    }catch(e){toast('发送失败: '+e.message,'err')}
  });
}
async function doVerifyCode(btn){
  var code=document.getElementById('cl-code').value.trim();
  if(!emailLoginId) return toast('请先发送验证码','err');
  if(!code) return toast('请输入验证码','err');
  busy(btn,async function(){
    try{
      var d=await api('login/email-code/verify',{loginId:emailLoginId,code:code,
        orgId:document.getElementById('cl-org').value.trim()||undefined,
        name:document.getElementById('cl-name').value.trim()||undefined});
      toast('登录成功: '+d.account.name,'ok');
      emailLoginId='';
      document.getElementById('cl-code').value='';
      document.getElementById('btn-code-verify').disabled=true;
      loadAccounts();
    }catch(e){toast('验证失败: '+e.message,'err')}
  });
}
async function doCookieLogin(btn){
  var cookie=document.getElementById('ck-clerk').value.trim();
  if(!cookie) return toast('第一框 Cookie 不能为空','err');
  busy(btn,async function(){
    try{
      var d=await api('login/cookie',{clerkCookie:cookie,
        sessionCookie:document.getElementById('ck-session').value.trim(),
        orgId:document.getElementById('ck-org').value.trim()||undefined,
        name:document.getElementById('ck-name').value.trim()||undefined});
      toast('登录成功: '+d.account.name,'ok');
      document.getElementById('ck-clerk').value='';
      document.getElementById('ck-session').value='';
      loadAccounts();
    }catch(e){toast('Cookie 登录失败: '+e.message,'err')}
  });
}
async function doLocalImport(btn){
  busy(btn,async function(){
    try{
      var d=await api('login/local',{name:document.getElementById('local-name').value.trim()||undefined});
      toast('已导入本机账号: '+d.account.name,'ok');
      loadAccounts();
    }catch(e){toast('本机导入失败: '+e.message,'err')}
  });
}
var picked=[];
var drop=document.getElementById('drop'), fileInput=document.getElementById('file');
drop.addEventListener('click',function(){fileInput.click()});
drop.addEventListener('dragover',function(e){e.preventDefault();drop.classList.add('over')});
drop.addEventListener('dragleave',function(){drop.classList.remove('over')});
drop.addEventListener('drop',function(e){
  e.preventDefault();drop.classList.remove('over');addFiles(e.dataTransfer.files);
});
fileInput.addEventListener('change',function(){addFiles(fileInput.files)});
function addFiles(fs){
  for(var i=0;i<fs.length;i++) picked.push(fs[i]);
  renderFiles();
}
function clearFiles(){picked=[];fileInput.value='';renderFiles()}
function renderFiles(){
  document.getElementById('btn-upload').disabled=picked.length===0;
  document.getElementById('file-list').innerHTML=picked.length
    ? '已选择 '+picked.length+' 个文件:'+picked.map(function(f){return esc(f.name)}).join('、')
    : '';
}
function readFile(f){
  return new Promise(function(resolve,reject){
    var r=new FileReader();
    r.onload=function(){resolve({filename:f.name,content:String(r.result)})};
    r.onerror=function(){reject(new Error(f.name+' 读取失败'))};
    r.readAsText(f);
  });
}
async function doUpload(){
  var btn=document.getElementById('btn-upload');
  await busy(btn,async function(){
    try{
      var items=await Promise.all(picked.map(readFile));
      reportImport(await api('accounts/import',{items:items}));
      clearFiles();
    }catch(e){toast('导入失败: '+e.message,'err')}
  });
}
function reportImport(d){
  var msg=[];
  if(d.added) msg.push('新增 '+d.added+' 个');
  if(d.updated) msg.push('更新 '+d.updated+' 个');
  if(msg.length) toast('导入成功:'+msg.join('、'),'ok');
  if(d.failed&&d.failed.length) toast('部分失败:'+d.failed.join('; '),'err');
  if(!msg.length&&(!d.failed||!d.failed.length)) toast('没有任何变化','info');
  loadAccounts();
}
async function doPaste(){
  var body=document.getElementById('paste-body').value.trim();
  if(!body) return toast('内容不能为空','err');
  try{
    reportImport(await api('accounts/import',{items:[{content:body}]}));
    document.getElementById('paste-body').value='';
  }catch(e){toast('导入失败: '+e.message,'err')}
}

// ---------- keys ----------
var KEY_CACHE=[];
function keyStatusCell(k){
  if(k.readonly) return '<span class="st disabled">环境变量</span>';
  if(k.enabled===false) return '<span class="st disabled">已停用</span>';
  if(k.expiresAt&&k.expiresAt<Date.now()) return '<span class="st expired">已过期</span>';
  return '<span class="st active">启用</span>';
}
function keyQuotaCell(used,limit){
  if(!limit) return '<div class="hint">不限</div><div class="hint">已用 '+num(used)+'</div>';
  var pct=Math.min(100,Math.max(0,(Number(used)||0)/(Number(limit)||1)*100));
  return '<div>'+num(used)+' / '+num(limit)+'</div><div class="bar"><i style="width:'+pct.toFixed(1)+'%"></i></div>';
}
function keyCacheCell(k){
  var hit=Number(k.usedCacheHit)||0, miss=Number(k.usedCacheMiss)||0;
  if(!hit&&!miss) return '<span class="hint">—</span>';
  return (hit/(hit+miss)*100).toFixed(1)+'%<div class="hint">'+fmtCompact(hit)+' / '+fmtCompact(miss)+'</div>';
}
async function loadKeys(){
  var tb=document.getElementById('key-body');
  try{
    var list=await api('keys');
    KEY_CACHE=list;
    document.getElementById('key-warn').innerHTML=list.length?''
      :'<div class="hint" style="color:var(--amber);margin-bottom:10px">⚠ 当前没有任何 Key —— 代理处于<b>免鉴权</b>状态，任何能访问到本服务的人都可以调用。建议立即创建一个。</div>';
    if(!list.length){tb.innerHTML='<tr><td colspan="9" class="empty">还没有 Key</td></tr>';return}
    tb.innerHTML=list.map(function(k){
      var env=!!k.readonly;
      return '<tr>'+
        '<td style="font-weight:600">'+esc(k.name)+'</td>'+
        '<td><code>'+esc(k.preview||'')+'</code>'+(k.key?' <button class="btn sm" onclick="copy(\\''+esc(k.key)+'\\')">复制</button>':'')+'</td>'+
        '<td>'+keyStatusCell(k)+'</td>'+
        '<td>'+keyQuotaCell(k.usedTokens,k.quotaTokens)+'</td>'+
        '<td>'+keyCacheCell(k)+'</td>'+
        '<td class="hint" style="max-width:180px">'+(k.models&&k.models.length?esc(k.models.join(', ')):'<span class="hint">不限</span>')+'</td>'+
        '<td>'+(k.expiresAt?ts(k.expiresAt):'<span class="hint">永久</span>')+'</td>'+
        '<td>'+rel(k.lastUsed)+'</td>'+
        '<td><div class="acts">'+
          (env?'<span class="hint">只读</span>':
            '<button class="btn sm" onclick="editKey(\\''+k.id+'\\')">配额</button>'+
            '<button class="btn sm" onclick="resetKeyUsage(\\''+k.id+'\\')">重置用量</button>'+
            '<button class="btn sm" onclick="toggleKey(\\''+k.id+'\\','+(k.enabled===false?'true':'false')+')">'+(k.enabled===false?'启用':'停用')+'</button>'+
            '<button class="btn sm" onclick="renameKey(\\''+k.id+'\\',\\''+esc(k.name).replace(/'/g,'')+'\\')">改名</button>'+
            '<button class="btn sm danger" onclick="delKey(\\''+k.id+'\\',\\''+esc(k.name).replace(/'/g,'')+'\\')">删除</button>')+
        '</div></td></tr>';
    }).join('');
  }catch(e){tb.innerHTML='<tr><td colspan="9" class="empty">加载失败: '+esc(e.message)+'</td></tr>'}
}
async function createKey(){
  try{
    var d=await api('keys/create',{
      key:document.getElementById('k-val').value.trim()||undefined,
      name:document.getElementById('k-name').value.trim()||undefined,
      quotaTokens:Number(document.getElementById('k-quota-tokens').value)||0,
      expiresAt:document.getElementById('k-expires').value?new Date(document.getElementById('k-expires').value).getTime():0,
      models:document.getElementById('k-models').value.trim()||'',
    });
    document.getElementById('k-val').value='';document.getElementById('k-name').value='';
    document.getElementById('k-quota-tokens').value='0';document.getElementById('k-expires').value='';document.getElementById('k-models').value='';
    openModal('Key 已创建',
      '<div class="hint">请立刻复制保存。</div>'+
      '<div class="mono" style="margin-top:10px;padding:12px;background:rgba(148,163,184,.1);border-radius:9px;word-break:break-all">'+esc(d.key.key)+'</div>',
      function(){copy(d.key.key);closeModal()});
    document.getElementById('m-ok').textContent='复制并关闭';
    loadKeys();
  }catch(e){toast('创建失败: '+e.message,'err')}
}
function localDateTime(ms){
  if(!ms) return '';
  var d=new Date(ms), p=function(x){return String(x).padStart(2,'0')};
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes());
}
function editKey(id){
  var k=KEY_CACHE.find(function(x){return x.id===id});
  if(!k) return;
  openModal('编辑 Key 配额',
    '<div class="grid2">'+
      '<div class="field"><label class="fl">Token 配额(0 = 不限)</label><input type="number" id="ek-qt" min="0" value="'+(k.quotaTokens||0)+'"></div>'+
      '<div class="field"><label class="fl">有效期(空 = 永久)</label><input type="datetime-local" id="ek-exp" value="'+localDateTime(k.expiresAt)+'"></div>'+
      '<div class="field"><label class="fl">模型白名单(逗号分隔)</label><input id="ek-models" value="'+esc((k.models||[]).join(', '))+'"></div>'+
    '</div>'+
    '<label class="chk"><input type="checkbox" id="ek-enabled" '+(k.enabled===false?'':'checked')+'> 启用这把 Key</label>'+
    '<div class="hint" style="margin-top:8px">已用 Token '+num(k.usedTokens)+'</div>',
    async function(){
      try{
        await api('keys/update',{
          id:id,
          quotaTokens:Number(document.getElementById('ek-qt').value)||0,
          expiresAt:document.getElementById('ek-exp').value?new Date(document.getElementById('ek-exp').value).getTime():0,
          models:document.getElementById('ek-models').value,
          enabled:document.getElementById('ek-enabled').checked,
        });
        closeModal();toast('已保存','ok');loadKeys();
      }catch(e){toast(e.message,'err')}
    });
}
function resetKeyUsage(id){
  confirmDanger('重置 Key 用量','只把该 Key 的已用 Token / 调用次数清零，不影响账号池与用量报表的历史统计。确定？',
    async function(){closeModal();try{await api('keys/reset-usage',{id:id});toast('已重置','ok');loadKeys()}catch(e){toast(e.message,'err')}});
}
async function toggleKey(id,enabled){
  try{await api('keys/update',{id:id,enabled:enabled});toast(enabled?'已启用':'已停用','ok');loadKeys()}
  catch(e){toast(e.message,'err')}
}
function renameKey(id,name){
  openModal('重命名 Key','<div class="field"><label class="fl">新名称</label><input id="mi" value="'+esc(name)+'"></div>',
    async function(){
      var v=document.getElementById('mi').value.trim();closeModal();
      if(!v) return;
      try{await api('keys/rename',{id:id,name:v});toast('已重命名','ok');loadKeys()}catch(e){toast(e.message,'err')}
    });
}
function delKey(id,name){
  confirmDanger('删除 Key','删除 <b>'+esc(name)+'</b> 后，使用该 Key 的客户端会立即收到 401。确定删除？',
    async function(){closeModal();try{await api('keys/delete',{id:id});toast('已删除','ok');loadKeys()}catch(e){toast(e.message,'err')}});
}

// ---------- models ----------
async function loadModels(){
  var tb=document.getElementById('model-body');
  tb.innerHTML='<tr><td colspan="6" class="empty">正在向上游查询…</td></tr>';
  try{
    var list=await api('models');
    if(!list.length){tb.innerHTML='<tr><td colspan="6" class="empty">上游没有返回模型</td></tr>';return}
    tb.innerHTML=list.map(function(m){
      return '<tr><td><code>'+esc(m.id)+'</code></td><td>'+esc(m.name||'')+'</td><td>'+esc(m.owned_by||'')+'</td>'+
        '<td>'+num(m.context_window||0)+'</td><td>'+(m.free?'<span class="st active">免费</span>':'—')+'</td>'+
        '<td><div class="acts">'+
          '<button class="btn sm" onclick="testModel(\\''+esc(m.id)+'\\')">连通测试</button>'+
          '<button class="btn sm" onclick="copy(\\''+esc(m.id)+'\\')">复制 ID</button>'+
        '</div></td></tr>';
    }).join('');
  }catch(e){tb.innerHTML='<tr><td colspan="6" class="empty">查询失败: '+esc(e.message)+'</td></tr>'}
}

// ---------- selftest ----------
var stDefaults={message:'',maxTokens:1024,timeoutMs:120000};
var stModelsLoaded=false;
var stInit=false;
var stPendingModel=null;
async function loadSelftest(force){
  if(force===true) stInit=false;
  try{
    var d=await api('selftest');
    stDefaults=d;
    if(!stInit){
      document.getElementById('st-msg').value=d.message;
      document.getElementById('st-max').value=d.maxTokens;
      document.getElementById('st-timeout').value=d.timeoutMs;
      stInit=true;
    }
    document.getElementById('st-msg-default').textContent=d.message;
    document.getElementById('st-loopback').innerHTML='测试目标:<code>'+esc(d.loopback)+'</code>';
    var sel=document.getElementById('st-key');
    var curKey=sel.value;
    sel.innerHTML='<option value="">(自动取第一个)</option>'+d.keys.map(function(k){
      return '<option value="'+esc(k.id)+'">'+esc(k.name)+' · '+esc(k.preview)+(k.readonly?' (环境变量)':'')+'</option>';
    }).join('');
    if(curKey&&d.keys.some(function(k){return k.id===curKey})) sel.value=curKey;
    document.getElementById('st-key-note').innerHTML=d.authDisabled
      ?'<span style="color:var(--amber)">当前没有任何 Key，代理处于免鉴权状态；测试会跳过鉴权环节。</span>'
      :'共 '+d.keys.length+' 个 Key，测试会用所选 Key 真实走一遍鉴权。';
  }catch(e){toast('加载测试参数失败: '+e.message,'err')}
  if(!stModelsLoaded) loadSelftestModels();
  else if(stPendingModel){document.getElementById('st-model').value=stPendingModel;stPendingModel=null}
}
function resetSelftestMsg(){document.getElementById('st-msg').value=stDefaults.message||''}
async function loadSelftestModels(){
  var sel=document.getElementById('st-model');
  var cur=sel.value;
  sel.innerHTML='<option value="">正在向上游查询…</option>';
  try{
    var list=await api('models');
    if(!list.length){sel.innerHTML='<option value="">上游没有返回模型</option>';stModelsLoaded=false;return}
    sel.innerHTML='<option value="">— 请选择模型 —</option>'+list.map(function(m){
      return '<option value="'+esc(m.id)+'">'+esc(m.id)+' ('+esc(m.owned_by||'')+')</option>';
    }).join('');
    if(cur&&list.some(function(m){return m.id===cur})) sel.value=cur;
    stModelsLoaded=true;
    if(stPendingModel){sel.value=stPendingModel;stPendingModel=null}
  }catch(e){
    sel.innerHTML='<option value="">查询失败</option>';stModelsLoaded=false;toast('拉取模型失败: '+e.message,'err');
  }
}
function testModel(model){stPendingModel=model;go('selftest')}
function renderSelftest(d){
  document.getElementById('st-verdict').innerHTML=
    '<div class="verdict '+(d.ok?'pass':'bad')+'">'+
      (d.ok?'✅ <b>链路正常</b>':'❌ <b>链路不通</b>')+
      '<span style="color:var(--text2);font-size:12.5px">— '+esc(d.stage||'')+'</span>'+
      '<span class="sub">'+(d.status?'HTTP '+d.status+' · ':'')+esc(d.model)+' · '+(d.ms||0)+'ms</span>'+
    '</div>';
  var rows=[
    ['测试消息',esc(d.message)],
    ['模型','<code>'+esc(d.model)+'</code>'+(d.answerModel&&d.answerModel!==d.model?' <span class="hint">(上游回报 '+esc(d.answerModel)+')</span>':'')],
    ['使用的 Key',esc(d.keyName||'—')],
    ['使用的账号',d.account?'<b>'+esc(d.account)+'</b>':'<span class="hint">未选到账号</span>'],
    ['请求方式',d.stream?'流式 (SSE)':'非流式 (JSON)'],
    ['耗时',(d.ms||0)+' ms'],
    ['Tokens',(d.tokensIn!=null?num(d.tokensIn):'—')+' 入 / '+(d.tokensOut!=null?num(d.tokensOut):'—')+' 出']
  ];
  if(!d.ok&&d.error) rows.push(['错误','<span style="color:var(--red)">'+esc(d.error)+'</span>']);
  if(!d.ok&&d.details) rows.push(['上游原文','<span class="hint">'+esc(d.details)+'</span>']);
  if(!d.ok&&d.pool) rows.push(['账号池状态','<span class="hint">'+esc(d.pool)+'</span>']);
  document.getElementById('st-info').innerHTML=rows.map(function(r){return '<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>'}).join('');
  var html='';
  if(!d.ok){
    html=d.error?'<div class="out" style="border-color:rgba(248,113,113,.4)">'+esc(d.error)+(d.details?'\\n\\n上游原文:\\n'+esc(d.details):'')+'</div>':'';
  }else{
    if(d.content){
      html+='<div style="margin-top:4px"><div class="hint">模型回复</div><div class="out">'+esc(d.content)+'</div></div>';
    }else{
      html+='<div class="out empty-out" style="border-color:rgba(245,158,11,.4)">⚠ 链路是通的，但正文为空。'+(d.reasoning?'模型只返回了思维链。':'可能是该模型不返回 content。')+'</div>';
    }
    if(d.reasoning){
      html+='<div style="margin-top:12px"><div class="hint">思维链(reasoning_content，'+d.reasoning.length+' 字符) <a href="#" onclick="toggleReasoning();return false" id="st-rz-link">展开</a></div>'+
        '<div class="out" id="st-reasoning" style="display:none;color:var(--text2)">'+esc(d.reasoning)+'</div></div>';
    }
  }
  document.getElementById('st-answer').innerHTML=html;
}
function toggleReasoning(){
  var box=document.getElementById('st-reasoning'), link=document.getElementById('st-rz-link');
  var show=box.style.display==='none';box.style.display=show?'block':'none';if(link)link.textContent=show?'收起':'展开';
}
function clearSelftest(){
  document.getElementById('st-verdict').innerHTML='';
  document.getElementById('st-info').innerHTML='';
  document.getElementById('st-answer').innerHTML='<div class="out empty-out">尚未测试。选好模型点「开始测试」，会向本代理发一次真实请求。</div>';
}
async function runSelftest(){
  var model=document.getElementById('st-model').value;
  if(!model){toast('请先选择模型','err');return}
  var btns=[document.getElementById('st-run'),document.getElementById('st-run2')];
  var msg=(document.getElementById('st-msg').value||'').trim();
  var stream=document.getElementById('st-stream').checked;
  btns.forEach(function(b){if(b){b.disabled=true;b.textContent=stream?'测试中(流式)…':'测试中…'}});
  clearSelftest();
  document.getElementById('st-verdict').innerHTML='<div class="verdict"><span class="st cooldown">进行中</span> 正在向本代理发起真实请求…<span class="sub">'+esc(model)+'</span></div>';
  try{
    var d=await api('selftest',{model:model,message:msg,stream:stream,
      maxTokens:document.getElementById('st-max').value,
      keyId:document.getElementById('st-key').value,
      timeoutMs:document.getElementById('st-timeout').value});
    renderSelftest(d);
    toast(d.ok?'链路正常 · '+d.ms+'ms':'链路不通: '+(d.error||''),d.ok?'ok':'err');
  }catch(e){
    document.getElementById('st-verdict').innerHTML='';
    document.getElementById('st-answer').innerHTML='<div class="out" style="border-color:rgba(248,113,113,.4)">'+esc(e.message)+'</div>';
    toast('测试失败: '+e.message,'err');
  }finally{
    btns.forEach(function(b){if(b){b.disabled=false;b.textContent='开始测试'}});
  }
}

// ---------- logs ----------
var autoTimer=null;
async function loadLogs(){
  var tb=document.getElementById('log-body');
  try{
    var list=await api('logs?limit=200');
    if(!list.length){tb.innerHTML='<tr><td colspan="10" class="empty">暂无请求</td></tr>';return}
    tb.innerHTML=list.map(function(l){
      var okReq=l.status>=200&&l.status<400;
      return '<tr>'+
        '<td class="mono">'+ts(l.ts)+'</td>'+
        '<td><span class="st '+(okReq?'active':'expired')+'">'+l.status+'</span></td>'+
        '<td class="mono">'+esc(l.path)+(l.stream?' <span class="hint">流</span>':'')+'</td>'+
        '<td>'+esc(l.model||'—')+'</td><td>'+esc(l.account||'—')+'</td><td>'+esc(l.keyName||'—')+'</td>'+
        '<td>'+num(l.tokensIn)+' / '+num(l.tokensOut)+'</td>'+
        '<td>'+(l.cacheHit||l.cacheMiss?('<span class="hint">'+fmtCompact(l.cacheHit)+'/'+fmtCompact(l.cacheMiss)+'</span>'):'<span class="hint">—</span>')+
          (l.firstTokenMs?' <span class="hint">首字 '+l.firstTokenMs+'ms</span>':'')+'</td>'+
        '<td>'+(l.ms||0)+'ms</td>'+
        '<td class="hint" style="max-width:280px">'+esc(l.error||'')+'</td></tr>';
    }).join('');
  }catch(e){tb.innerHTML='<tr><td colspan="10" class="empty">加载失败: '+esc(e.message)+'</td></tr>'}
}
async function showHistoryLogs(){
  try{
    var f=await api('logs/files');
    if(!f.files.length) return toast('还没有落盘日志','info');
    var latest=f.files[f.files.length-1];
    var h=await api('logs/history?day='+encodeURIComponent(latest.day)+'&limit=300');
    var rows=h.records.map(function(r){
      return '<tr><td class="mono">'+ts(r.ts)+'</td><td>'+r.status+'</td><td class="mono">'+esc(r.path)+'</td>'+
        '<td>'+esc(r.model||'—')+'</td><td>'+esc(r.accountName||'—')+'</td>'+
        '<td>'+num(r.tokensIn)+'/'+num(r.tokensOut)+'</td>'+
        '<td>'+num(r.latencyMs)+'ms</td></tr>';
    }).join('');
    openModal('落盘请求日志 · '+latest.day,
      '<div class="hint" style="margin-bottom:10px">目录 <code>'+esc(f.dir)+'</code>，共 '+f.files.length+' 天；本日 '+h.total+' 条，显示最近 '+h.records.length+' 条。</div>'+
      '<div class="tw" style="max-height:60vh;overflow:auto"><table><thead><tr><th>时间</th><th>状态</th><th>路径</th><th>模型</th><th>账号</th><th>Token</th><th>耗时</th></tr></thead><tbody>'+rows+'</tbody></table></div>',
      closeModal);
    document.getElementById('m-ok').textContent='关闭';
  }catch(e){toast('读取落盘日志失败: '+e.message,'err')}
}
function toggleAuto(){
  var btn=document.getElementById('btn-auto');
  if(autoTimer){clearInterval(autoTimer);autoTimer=null;btn.textContent='开启自动刷新';return}
  autoTimer=setInterval(loadLogs,4000);btn.textContent='停止自动刷新(4s)';
}
function clearLogs(){
  confirmDanger('清空日志','日志只在内存里，清空后无法恢复(不影响统计数据)。确定？',async function(){
    closeModal();try{await api('logs/clear',{});toast('已清空','ok');loadLogs()}catch(e){toast(e.message,'err')}
  });
}

// ---------- settings ----------
async function loadSettings(){
  try{
    var s=await api('settings');
    document.getElementById('s-strategy').value=s.strategy;
    document.getElementById('s-cooldown').value=s.cooldownMinutes;
    document.getElementById('s-sticky').checked=s.stickyEnabled!==false;
    document.getElementById('s-sticky-ttl').value=s.stickyTtlMinutes||30;
    document.getElementById('pw-src').innerHTML=
      s.passwordSource==='stored'?'当前使用<b>后台设置的密码</b>(已加盐哈希保存)。'
      :s.passwordSource==='env'?'当前使用环境变量 <code>CAPY2API_ADMIN_PASSWORD</code>。在此修改后将改用后台保存的密码。'
      :'⚠ 未设置密码。';
    document.getElementById('s-env').innerHTML=
      '<dt>Realtime</dt><dd>'+esc(String(s.env.realtime))+'</dd>'+
      '<dt>线程复用</dt><dd>'+esc(String(s.env.threadReuse))+'</dd>'+
      '<dt>设备机器工具</dt><dd><code>'+esc(String(s.env.machineTools))+'</code>'+
        (s.env.machineTools==='full'?' <span class="hint">(允许 bash 命令执行)</span>':s.env.machineTools==='files'?' <span class="hint">(仅文件工具，bash 被拒绝)</span>':' <span class="hint">(全部机器工具禁用)</span>')+'</dd>'+
      '<dt>原生工具</dt><dd>'+(s.env.nativeTools?'<span class="st active">允许</span>':'<span class="st disabled">已禁用</span>')+
        ' <span class="hint">'+(s.env.nativeTools?'请求未带 tools 时 Capy 可用内置工具':'请求未带 tools 时也禁止 Capy 内置工具')+'</span></dd>';
    var ov=await api('overview');
    document.getElementById('s-datadir').textContent=ov.dataDir+'/store.json';
  }catch(e){toast('加载设置失败: '+e.message,'err')}
}
async function saveSettings(){
  try{
    await api('settings',{strategy:document.getElementById('s-strategy').value,
      cooldownMinutes:document.getElementById('s-cooldown').value,
      stickyEnabled:document.getElementById('s-sticky').checked,
      stickyTtlMinutes:Number(document.getElementById('s-sticky-ttl').value)||30});
    toast('设置已保存','ok');
  }catch(e){toast(e.message,'err')}
}
async function changePassword(){
  var a=document.getElementById('s-pw1').value, b=document.getElementById('s-pw2').value;
  if(a.length<6) return toast('密码至少 6 位','err');
  if(a!==b) return toast('两次输入不一致','err');
  try{
    await api('password',{next:a});
    toast('密码已修改，即将重新登录…','ok');
    setTimeout(function(){location.href='/admin/login'},1200);
  }catch(e){toast(e.message,'err')}
}

// ---------- usage ----------
var U_RANGE='today', U_METRIC='requests', U_DATA=null;
var U_RANGE_TEXT={today:'今日','7d':'近 7 天','30d':'近 30 天','90d':'近 90 天',all:'全部'};
function setUsageRange(r){
  U_RANGE=r;
  document.querySelectorAll('#u-range .btn').forEach(function(b){b.classList.toggle('active',b.dataset.range===r)});
  loadUsage();
}
function setUsageMetric(m){
  U_METRIC=m;
  document.querySelectorAll('#u-metric .btn').forEach(function(b){b.classList.toggle('active',b.dataset.metric===m)});
  if(U_DATA) renderUsageChart(U_DATA);
}
function usageMetricValue(p){
  if(U_METRIC==='tokens') return (Number(p.tokensIn)||0)+(Number(p.tokensOut)||0);
  return Number(p.requests)||0;
}
function usageCacheCell(r){
  if(r.cacheHitRate===null||r.cacheHitRate===undefined) return '<span class="hint">—</span>';
  return fmtPct(r.cacheHitRate)+'<div class="hint">'+fmtCompact(r.cacheHit)+' / '+fmtCompact(r.cacheMiss)+'</div>';
}
function usageLatencyCell(r){
  if(r.avgFirstTokenMs===null&&r.avgLatencyMs===null) return '<span class="hint">—</span>';
  return '<div>首字 '+(r.avgFirstTokenMs===null?'—':fmtMs(r.avgFirstTokenMs))+'</div>'+
    '<div class="hint">延迟 '+(r.avgLatencyMs===null?'—':fmtMs(r.avgLatencyMs))+'</div>';
}
async function loadUsage(){
  try{
    var arr=await Promise.all([
      api('usage?range='+encodeURIComponent(U_RANGE)),
      api('usage/health').catch(function(){return null})
    ]);
    U_DATA=arr[0];
    renderUsage(U_DATA);
    renderUsageHealth(arr[1]);
  }catch(e){toast('加载用量统计失败: '+e.message,'err')}
}
function renderUsageHealth(h){
  var box=document.getElementById('u-health');
  if(!h){box.innerHTML='';return}
  if(h.ok){box.innerHTML='<div class="verdict pass">✅ 用量统计与请求日志一致<span class="sub">'+num(h.logs.requests)+' 次请求 · '+esc(h.day)+'</span></div>';return}
  if(!h.coverage&&!h.logs.requests){box.innerHTML='<div class="verdict"><span class="hint">今日暂无落盘请求日志，无法自检。</span></div>';return}
  var d=h.diff||{};
  box.innerHTML='<div class="verdict bad">⚠ 用量统计与请求日志不一致<span class="sub">日志 '+num(h.logs.requests)+' / 统计 '+num(h.usage.requests)+'</span></div>'+
    '<div class="hint" style="margin:-4px 0 12px">差异: 请求 '+(d.requests>0?'+':'')+d.requests+
    ' · 输入 token '+(d.tokensIn>0?'+':'')+d.tokensIn+' · 输出 token '+(d.tokensOut>0?'+':'')+d.tokensOut+
    ' <button class="btn sm" onclick="rebuildUsage()">按日志重建今日</button></div>';
}
function rebuildUsage(){
  confirmDanger('按日志重建用量','用今天落盘的请求日志重新计算今天的用量统计。确定？',async function(){
    closeModal();
    try{
      var d=new Date(), p=function(x){return String(x).padStart(2,'0')};
      var day=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
      var r=await api('usage/rebuild',{days:[day]});
      toast('重建完成:'+r.records+' 条日志','ok');loadUsage();
    }catch(e){toast('重建失败: '+e.message,'err')}
  });
}
function renderUsage(d){
  var t=d.totals||{}, lt=d.lifetime||{}, rl=U_RANGE_TEXT[d.range]||d.range;
  var cards=[
    [rl+'请求',num(t.requests),'成功 '+num(t.success)+(t.fail?' / 失败 '+num(t.fail):'')],
    ['成功率',t.requests?((t.success||0)/t.requests*100).toFixed(1)+'%':'—','失败 '+num(t.fail)],
    [rl+' Token',fmtCompact(t.tokens),'入 '+fmtCompact(t.tokensIn)+' / 出 '+fmtCompact(t.tokensOut)],
    ['缓存命中率',fmtPct(t.cacheHitRate),'命中 '+fmtCompact(t.cacheHit)+' / 未命中 '+fmtCompact(t.cacheMiss)],
    ['平均首字',fmtMs(t.avgFirstTokenMs),'平均延迟 '+fmtMs(t.avgLatencyMs)+' · '+(t.tokensPerSec===null?'—':t.tokensPerSec+' tok/s')],
    ['累计 Token',fmtCompact(lt.tokens),'累计请求 '+num(lt.requests)]
  ];
  document.getElementById('u-cards').innerHTML=cards.map(function(c){
    return '<div class="card"><div class="num">'+esc(c[1])+'</div><div class="label">'+esc(c[0])+'</div>'+
      '<div class="hint" style="margin-top:3px">'+esc(c[2])+'</div></div>';
  }).join('');
  document.getElementById('u-hint').innerHTML='Token 为 prompt + completion；首字/延迟来自请求日志。明细保留 '+d.retentionDays+' 天。';
  renderUsageChart(d);
  renderUsageAccounts(d);
  renderUsageModels(d);
  renderUsageKeys(d);
}
function usageChartSvg(d){
  var series=d.series||[];
  var W=760,H=230,pl=66,pr=14,pt=16,pb=30;
  var pw=W-pl-pr, ph=H-pt-pb;
  var vals=series.map(usageMetricValue);
  var max=Math.max.apply(null,vals.concat([0]));
  if(!max) return '<div class="empty">该范围暂无用量数据</div>';
  var nice=Math.pow(10,Math.floor(Math.log10(max)));
  var top=Math.ceil(max/nice*2)/2*nice;
  if(top<=0) top=max;
  var out='<svg class="uchart m-'+U_METRIC+'" viewBox="0 0 '+W+' '+H+'" role="img">';
  for(var g=0;g<=4;g++){
    var gy=pt+ph-(ph*g/4);
    out+='<line class="gl" x1="'+pl+'" y1="'+gy.toFixed(1)+'" x2="'+(W-pr)+'" y2="'+gy.toFixed(1)+'"/>';
    out+='<text class="ylbl" x="'+(pl-6)+'" y="'+(gy+3).toFixed(1)+'">'+esc(fmtCompact(top*g/4))+'</text>';
  }
  var n=series.length;
  var every=n<=1?1:n<=7?1:n<=24?3:n<=31?5:15;
  if(d.granularity==='hour'||n<=14){
    var slot=pw/n, bw=Math.max(2,slot*0.58);
    for(var i=0;i<n;i++){
      var v=vals[i], h=ph*v/top, x=pl+slot*i+(slot-bw)/2, y=pt+ph-h;
      out+='<rect class="bar-'+U_METRIC+'" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(0,h).toFixed(1)+'" rx="1.5">'+
        '<title>'+esc(series[i].label)+'　请求 '+num(series[i].requests)+' · Token '+num((series[i].tokensIn||0)+(series[i].tokensOut||0))+'</title></rect>';
      if(i%every===0) out+='<text class="lbl" x="'+(x+bw/2).toFixed(1)+'" y="'+(H-10)+'" text-anchor="middle">'+esc(series[i].label)+'</text>';
    }
  }else{
    var pts=[];
    for(var j=0;j<n;j++){
      var px=pl+(n===1?pw/2:pw*j/(n-1)), py=pt+ph-ph*vals[j]/top;
      pts.push([px,py]);
    }
    var line=pts.map(function(pt,k){return (k?'L':'M')+pt[0].toFixed(1)+' '+pt[1].toFixed(1)}).join(' ');
    out+='<path class="area" d="'+line+' L '+pts[n-1][0].toFixed(1)+' '+(pt+ph)+' L '+pts[0][0].toFixed(1)+' '+(pt+ph)+' Z"/>';
    out+='<path class="line" d="'+line+'"/>';
    for(var k2=0;k2<n;k2++){
      if(k2%every!==0&&k2!==n-1) continue;
      out+='<circle class="dot" cx="'+pts[k2][0].toFixed(1)+'" cy="'+pts[k2][1].toFixed(1)+'" r="2"></circle>';
      out+='<text class="lbl" x="'+pts[k2][0].toFixed(1)+'" y="'+(H-10)+'" text-anchor="middle">'+esc(series[k2].label)+'</text>';
    }
  }
  return out+'</svg>';
}
function renderUsageChart(d){
  document.getElementById('u-chart').innerHTML=usageChartSvg(d);
  document.getElementById('u-chart-hint').textContent=(d.granularity==='hour'?'按小时':'按天')+'展示趋势。';
}
function renderUsageAccounts(d){
  var tb=document.getElementById('u-acc-body');
  var rows=d.byAccount||[];
  if(!rows.length){tb.innerHTML='<tr><td colspan="8" class="empty">还没有账号</td></tr>';return}
  tb.innerHTML=rows.map(function(a){
    var st=a.status||'active';
    var cls=(st==='deleted')?'disabled':st;
    var stText=(st==='deleted')?'已删除':(ST_TEXT[st]||st);
    var lt=a.lifetime||{};
    return '<tr>'+
      '<td style="font-weight:600">'+esc(a.name)+'</td>'+
      '<td><span class="st '+cls+'">'+esc(stText)+'</span></td>'+
      '<td>'+num(a.requests)+(a.fail?' <span style="color:var(--red)">('+num(a.fail)+' 失败)</span>':'')+'</td>'+
      '<td>'+num(a.tokensIn)+'</td><td>'+num(a.tokensOut)+'</td>'+
      '<td>'+usageCacheCell(a)+'</td>'+
      '<td>'+usageLatencyCell(a)+'</td>'+
      '<td>'+num((lt.tokensIn||0)+(lt.tokensOut||0))+'</td></tr>';
  }).join('');
}
function renderUsageModels(d){
  var tb=document.getElementById('u-model-body');
  var rows=d.byModel||[];
  if(!rows.length){tb.innerHTML='<tr><td colspan="6" class="empty">暂无模型用量</td></tr>';return}
  tb.innerHTML=rows.map(function(m){
    return '<tr>'+
      '<td class="mono">'+esc(m.name||m.model)+'</td>'+
      '<td>'+num(m.requests)+'</td><td>'+num(m.tokens)+'</td>'+
      '<td>'+usageCacheCell(m)+'</td>'+
      '<td>'+usageLatencyCell(m)+'</td>'+
      '<td>'+(m.tokensPerSec===null||m.tokensPerSec===undefined?'—':m.tokensPerSec+' tok/s')+'</td></tr>';
  }).join('');
}
function renderUsageKeys(d){
  var tb=document.getElementById('u-key-body');
  var rows=d.byKey||[];
  if(!rows.length){tb.innerHTML='<tr><td colspan="4" class="empty">暂无 Key 用量</td></tr>';return}
  tb.innerHTML=rows.map(function(k){
    return '<tr><td style="font-weight:600">'+esc(k.name)+'</td><td>'+num(k.requests)+'</td><td>'+num(k.tokens)+'</td><td>'+usageCacheCell(k)+'</td></tr>';
  }).join('');
}

// ---------- proxies ----------
var PROXY_DATA=[], PROXY_SEL={}, PROXY_BUSY=false;
function proxySelectedIds(){return PROXY_DATA.filter(function(p){return PROXY_SEL[p.id]}).map(function(p){return p.id})}
function updateProxyBulk(){
  var ids=proxySelectedIds();
  var bar=document.getElementById('p-bulk-bar');
  if(bar) bar.textContent=ids.length?('已选 '+ids.length+' / 共 '+PROXY_DATA.length+' 个'):'';
  var all=document.getElementById('p-all');
  if(all){all.checked=PROXY_DATA.length>0&&ids.length===PROXY_DATA.length;all.indeterminate=ids.length>0&&ids.length<PROXY_DATA.length}
  ['p-test-selected','p-enable-selected','p-disable-selected','p-delete-selected'].forEach(function(id){
    var b=document.getElementById(id); if(b) b.disabled=PROXY_BUSY||ids.length===0;
  });
}
function setAllProxiesSelected(v){PROXY_DATA.forEach(function(p){PROXY_SEL[p.id]=v});renderProxies()}
function proxyToggle(id,v){PROXY_SEL[id]=v;updateProxyBulk()}
function proxyHealthCell(p){
  if(p.pool) return '<span class="hint">跳过健康检查</span>';
  if(p.cooldownUntil&&p.cooldownUntil>Date.now()) return '<span class="st cooldown">冷却 '+Math.ceil((p.cooldownUntil-Date.now())/1000)+'s</span>';
  if(p.healthy===false) return '<span class="st expired">异常</span>';
  return '<span class="st active">正常</span>';
}
function proxyTestCell(p){
  var t=p.lastTest;
  if(!t) return '<span class="hint">未测试</span>';
  return (t.ok?'<span style="color:var(--green)">✅ ':'<span style="color:var(--red)">❌ ')+
    (t.status?('HTTP '+t.status+' · '):'')+(t.ms||0)+'ms</span>'+
    '<div class="hint" style="max-width:220px">'+esc(t.error||'')+'</div>';
}
async function loadProxies(){
  try{var d=await api('proxies');PROXY_DATA=d.proxies||[];renderProxies()}
  catch(e){toast('加载代理池失败: '+e.message,'err')}
}
function renderProxies(){
  var sum={total:PROXY_DATA.length,enabled:0,healthy:0,pool:0,cooldown:0};
  PROXY_DATA.forEach(function(p){if(p.enabled)sum.enabled++;if(p.healthy&&p.enabled)sum.healthy++;if(p.pool)sum.pool++;if(p.cooldownUntil&&p.cooldownUntil>Date.now())sum.cooldown++});
  var sm=document.getElementById('p-summary');
  if(sm) sm.innerHTML='共 <b>'+sum.total+'</b> 个 · 启用 '+sum.enabled+' · 正常 '+sum.healthy+' · 轮换池 '+sum.pool+' · 冷却 '+sum.cooldown;
  var tb=document.getElementById('p-body');
  if(!PROXY_DATA.length){tb.innerHTML='<tr><td colspan="8" class="empty">代理池为空 —— 在上方添加一个代理</td></tr>';updateProxyBulk();return}
  tb.innerHTML=PROXY_DATA.map(function(p){
    return '<tr>'+
      '<td><input type="checkbox" '+(PROXY_SEL[p.id]?'checked':'')+' onchange="proxyToggle(\\''+p.id+'\\',this.checked)"></td>'+
      '<td><code>'+esc(p.address)+'</code></td>'+
      '<td>'+(p.pool?'<span class="st active">轮换池</span>':'<span class="st disabled">静态</span>')+'</td>'+
      '<td>'+(p.enabled?'启用':'<span class="hint">停用</span>')+'</td>'+
      '<td>'+proxyHealthCell(p)+'</td>'+
      '<td>'+num(p.bound)+'</td>'+
      '<td>'+proxyTestCell(p)+'</td>'+
      '<td><div class="acts">'+
        '<button class="btn sm" onclick="testProxy(\\''+p.id+'\\')">测试</button>'+
        '<button class="btn sm" onclick="toggleProxy(\\''+p.id+'\\','+(p.enabled?'false':'true')+')">'+(p.enabled?'停用':'启用')+'</button>'+
        '<button class="btn sm danger" onclick="deleteProxy(\\''+p.id+'\\')">删除</button>'+
      '</div></td></tr>';
  }).join('');
  updateProxyBulk();
}
async function addProxy(){
  var input=document.getElementById('p-new');
  var v=input.value.trim();
  if(!v) return toast('代理地址不能为空','err');
  try{var d=await api('proxies',{value:v});input.value='';toast('已添加 '+d.added+' 个代理','ok');loadProxies()}
  catch(e){toast(e.message,'err')}
}
async function bulkAddProxies(){
  var ta=document.getElementById('p-bulk');
  var text=ta.value;
  if(!text.trim()) return toast('请先粘贴代理列表','err');
  try{
    var d=await api('proxies/bulk',{text:text});
    var msg='新增 '+d.added+' 个';
    if(d.skipped&&d.skipped.length) msg+=' · 跳过 '+d.skipped.length+' 个';
    if(d.invalid&&d.invalid.length) msg+=' · 无效 '+d.invalid.length+' 个';
    document.getElementById('p-add-status').textContent=msg;
    if(d.invalid&&d.invalid.length) toast('部分代理无效: '+d.invalid[0].error,'err');
    else toast(msg,'ok');
    ta.value='';loadProxies();
  }catch(e){toast(e.message,'err')}
}
async function testProxies(ids){
  if(PROXY_BUSY||!ids.length) return;
  PROXY_BUSY=true;updateProxyBulk();
  var btn=document.getElementById('p-test-selected');
  var ok=0,bad=0;
  try{
    for(var i=0;i<ids.length;i+=4){
      var chunk=ids.slice(i,i+4);
      if(btn) btn.textContent='测试中 '+(i+chunk.length)+'/'+ids.length;
      var d=await api('proxies/test',{ids:chunk});
      Object.keys(d.results||{}).forEach(function(id){d.results[id].ok?ok++:bad++});
      PROXY_DATA=d.proxies||PROXY_DATA;renderProxies();
    }
    toast('测试完成:成功 '+ok+' / 失败 '+bad,'ok');
  }catch(e){toast('测试失败: '+e.message,'err')}
  finally{PROXY_BUSY=false;if(btn)btn.textContent='测试选中';updateProxyBulk()}
}
function testProxy(id){testProxies([id])}
function testSelectedProxies(){testProxies(proxySelectedIds())}
async function setProxyEnabled(ids,enabled){
  if(PROXY_BUSY||!ids.length) return;
  try{
    var d=await api('proxies/enabled',{ids:ids,enabled:enabled});
    toast((enabled?'已启用 ':'已停用 ')+d.changed.length+' 个代理','ok');
    PROXY_DATA=d.proxies||PROXY_DATA;renderProxies();
  }catch(e){toast(e.message,'err')}
}
function setSelectedProxiesEnabled(v){setProxyEnabled(proxySelectedIds(),v)}
function toggleProxy(id,v){setProxyEnabled([id],v)}
function deleteProxy(id){
  var p=PROXY_DATA.find(function(x){return x.id===id});
  confirmDanger('删除代理','删除 <b>'+esc(p?p.address:id)+'</b>？绑定到它的账号会自动退回轮询。',
    function(){closeModal();removeProxies([id])});
}
function deleteSelectedProxies(){
  var ids=proxySelectedIds();if(!ids.length)return;
  confirmDanger('删除选中代理','将删除 '+ids.length+' 个代理；绑定到它们的账号会自动退回轮询。确定？',
    function(){closeModal();removeProxies(ids)});
}
async function removeProxies(ids){
  try{
    var d=await api('proxies/delete',{ids:ids});
    ids.forEach(function(id){delete PROXY_SEL[id]});
    toast('已删除 '+d.removed.length+' 个代理','ok');
    PROXY_DATA=d.proxies||[];renderProxies();
  }catch(e){toast(e.message,'err')}
}

// ---------- boot ----------
clearSelftest();
var hash=(location.hash||'#dash').slice(1);
go(hash in LOADERS ? hash : 'dash');
loadDash();
setInterval(function(){if(document.getElementById('p-dash').classList.contains('active'))loadDash()},15000);
setInterval(function(){if(document.getElementById('p-accounts').classList.contains('active') && !ACC_BUSY) loadAccounts()},10000);
setInterval(function(){if(document.getElementById('p-usage').classList.contains('active'))loadUsage()},30000);
</script>
</body></html>`;
}
