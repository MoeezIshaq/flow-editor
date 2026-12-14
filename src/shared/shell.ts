import { icon } from './icons';

/** The webview's static markup. Shared by the host (real page) and the tests (jsdom) so they cannot drift. */
export const SHELL_HTML = `<div id="toolbar"></div>
<div id="find"><input id="find-q" placeholder="Find"><input id="find-r" placeholder="Replace"><button id="find-next">Next</button><button id="find-all">Replace all</button><span id="find-count"></span><button id="find-close" title="Close">${icon('close', 14)}</button></div>
<div id="linkbar"><input id="link-url" placeholder="https://… or ./file.md#heading"><button id="link-ok">Apply</button><button id="link-remove">Remove</button><button id="link-close" title="Close">${icon('close', 14)}</button></div>
<div id="layout">
  <main id="main"><div id="info"></div><div id="editor"></div></main>
  <aside id="side">
    <div class="side-head"><b>Properties</b><button id="side-close" title="Close panel">${icon('close', 16)}</button></div>
    <div class="side-tabs" id="side-tabs"></div>
    <div class="side-body">
      <nav id="outline" class="pane" data-pane="outline"></nav>
      <div id="props" class="pane" data-pane="props"></div>
      <div id="links" class="pane" data-pane="links"></div>
      <div id="graphpane" class="pane" data-pane="graph"></div>
      <div id="comments" class="pane" data-pane="comments"></div>
      <div id="issues" class="pane" data-pane="issues"></div>
    </div>
  </aside>
</div>
<div id="status"></div>`;
