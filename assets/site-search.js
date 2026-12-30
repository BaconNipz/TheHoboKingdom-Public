const siteSearch = document.querySelector("[data-site-search]");
if(siteSearch){
  const query=siteSearch.querySelector("[data-site-search-query]");
  const project=siteSearch.querySelector("[data-site-search-project]");
  const type=siteSearch.querySelector("[data-site-search-type]");
  const entries=[...siteSearch.querySelectorAll("[data-site-entry]")];
  const count=siteSearch.querySelector("[data-site-search-count]");
  const params=new URLSearchParams(location.search);
  query.value=params.get("q")||"";
  if([...project.options].some(o=>o.value===params.get("project"))) project.value=params.get("project");
  if([...type.options].some(o=>o.value===params.get("type"))) type.value=params.get("type");
  const render=()=>{
    const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let shown=0;
    for(const entry of entries){
      const ok=terms.every(t=>entry.dataset.search.includes(t))&&(project.value==="all"||entry.dataset.project===project.value)&&(type.value==="all"||entry.dataset.type===type.value);
      entry.hidden=!ok;
      if(ok) shown++;
    }
    count.textContent=shown+" public result"+(shown===1?"":"s")+".";
    const next=new URLSearchParams();
    if(query.value.trim())next.set("q",query.value.trim());
    if(project.value!=="all")next.set("project",project.value);
    if(type.value!=="all")next.set("type",type.value);
    history.replaceState(null,"",location.pathname+(next.size?"?"+next:""));
  };
  query.addEventListener("input",render);project.addEventListener("change",render);type.addEventListener("change",render);render();
}
