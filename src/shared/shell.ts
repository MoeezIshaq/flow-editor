/** The webview's static markup. Shared by the host (real page) and the tests (jsdom) so they cannot drift. */
const cod = (n: string) => `<span class="codicon codicon-${n}" aria-hidden="true"></span>`;

export const SHELL_HTML = `<div id="toolbar" class="ui-toolbar" role="toolbar" aria-label="Editor toolbar"></div>
<div id="find" class="ui-find-bar" role="search">
  <input id="find-q" class="ui-input" placeholder="Find" aria-label="Find">
  <span id="find-count" class="ui-find-count"></span>
  <button id="find-prev" class="ui-icon-button sm" title="Previous match" aria-label="Previous match">${cod('arrow-up')}</button>
  <button id="find-next" class="ui-icon-button sm" title="Next match" aria-label="Next match">${cod('arrow-down')}</button>
  <button id="find-toggle" class="ui-icon-button sm" title="Toggle replace" aria-label="Toggle replace">${cod('replace')}</button>
  <span class="ui-find-replace"><input id="find-r" class="ui-input" placeholder="Replace" aria-label="Replace"><button id="find-all" class="ui-button">Replace all</button></span>
  <button id="find-close" class="ui-icon-button sm" title="Close" aria-label="Close find bar">${cod('close')}</button>
</div>
<div id="layout">
  <main id="main"><div id="info"></div><div id="editor"></div></main>
  <aside id="inspector" class="inspector" aria-label="Properties">
    <div class="inspector-head"><span>Properties</span><button id="inspector-close" class="ui-icon-button sm" title="Close panel" aria-label="Close panel">${cod('close')}</button></div>
    <div class="inspector-tabs" id="inspector-tabs" role="tablist"></div>
    <div class="inspector-body">
      <section id="outline" class="inspector-pane" data-pane="outline"></section>
      <section id="props" class="inspector-pane" data-pane="props"></section>
      <section id="links" class="inspector-pane" data-pane="links"></section>
      <section id="graphpane" class="inspector-pane" data-pane="graph"></section>
      <section id="comments" class="inspector-pane" data-pane="comments"></section>
    </div>
  </aside>
</div>
<div id="feedback" class="ui-feedback" aria-live="polite"></div>
<div id="status"></div>`;
