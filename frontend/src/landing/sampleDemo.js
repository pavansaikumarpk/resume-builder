// Fictional, locally evaluated demonstration. No account, network or AI calls.
export const sample = Object.freeze({
  name:'Sample Student',
  role:'Backend Engineering Intern',
  requirements:['Java & Spring Boot','REST APIs','SQL databases','Automated testing'],
  job:'Help build backend services using Java and Spring Boot. Implement REST APIs, work with SQL databases and write automated tests.',
  education:'B.Tech · Computer Science · Final year',
  project:'College Library Management System',
  summary:'Final-year computer science student seeking an internship.',
  bullets:[
    'Used Java, Spring Boot and MySQL for a library project with REST APIs for book search and borrowing.',
    'Wrote JUnit tests for book search and borrowing endpoints.',
    'Worked on the college library project.'
  ],
  skills:'Java, Spring Boot, MySQL, REST APIs, JUnit'
});
export const recommendations = [
  {id:'project',action:'replace',section:'Projects · Point 1',original:sample.bullets[0],options:[
    {text:'Implemented REST APIs for book search and borrowing in a Java and Spring Boot library application backed by MySQL.',reason:'Leads with the API implementation required by the internship.'},
    {text:'Built a Java and Spring Boot library service using MySQL, exposing REST endpoints for book search and borrowing.',reason:'Emphasizes backend service design and database experience.'}
  ]},
  {id:'summary',action:'replace',section:'Professional summary',original:sample.summary,options:[
    {text:'Final-year computer science student with Java, Spring Boot and MySQL project experience implementing REST APIs and writing JUnit tests.',reason:'Connects existing project and testing experience to the job.'},
    {text:'Final-year computer science student focused on backend development, with a library application project using Java, Spring Boot, REST APIs and MySQL.',reason:'Highlights relevant backend experience without overstating seniority.'}
  ]},
  {id:'redundant',action:'remove',section:'Projects · Point 3',original:sample.bullets[2],reason:'Repeats the project heading without adding a specific contribution.',options:[]}
];
export const initialDemo=()=>({choices:{},history:[]});
export function demoReducer(state,event){
  if(event.type==='reset')return initialDemo();
  if(event.type==='undo'){
    const last=state.history.at(-1);
    if(!last)return state;
    const choices={...state.choices};delete choices[last];
    return {choices,history:state.history.slice(0,-1)};
  }
  const point=recommendations.find(p=>p.id===event.id);
  if(!point||state.choices[point.id])return state;
  let choice;
  if(event.type==='skip')choice={status:'skipped'};
  else if(event.type==='apply'){
    if(point.action==='replace'&&(!Number.isInteger(event.option)||!point.options[event.option]))return state;
    choice={status:'applied',option:point.action==='replace'?event.option:null};
  }else return state;
  return {choices:{...state.choices,[point.id]:choice},history:[...state.history,point.id]};
}
export function sampleResume(state){
  const replacement=(id,fallback)=>{
    const chosen=state.choices[id];
    const point=recommendations.find(p=>p.id===id);
    return chosen?.status==='applied'?point.options[chosen.option]?.text??fallback:fallback;
  };
  const bullets=[replacement('project',sample.bullets[0]),sample.bullets[1]];
  if(state.choices.redundant?.status!=='applied')bullets.push(sample.bullets[2]);
  return {summary:replacement('summary',sample.summary),bullets};
}
