// Canonical display names and literal aliases. Related responsibilities are
// handled separately so that "answered tickets" never implies a particular CRM.
const vocabulary = [
  // Engineering, mobile, cloud, analytics and AI
  'Redux','Next.js','Tailwind CSS','GraphQL Code Generator','Svelte','Vite','Jest','Cypress','Selenium',
  'Flutter','Dart','React Native','Android SDK','SwiftUI','Jetpack Compose','Firebase','Xcode',
  'Jenkins','GitLab CI','Ansible','Helm','Prometheus','Grafana','Bash','Snowflake','BigQuery',
  'Databricks','Apache Airflow','Apache Spark','dbt','Looker','Power Query','DAX','VBA','MATLAB',
  'ChromaDB','Ollama','Hugging Face','Vector search','Embeddings','Fine-tuning','Prompt testing',
  // Product, design, research and delivery
  'Figma','SketchUp','Adobe Illustrator','Photoshop','Adobe XD','Canva','Jira','Confluence','Asana',
  'Product discovery','User research','Usability testing','Wireframing','Prototyping','Product strategy',
  'Product roadmaps','Market research','Product analytics','Project management','Stakeholder management',
  // Sales, marketing and customer operations
  'HubSpot','Salesforce','Google Ads','Meta Ads','Copywriting','Content marketing','Email marketing',
  'Lead generation','Account management','Cold calling','Sales prospecting','Customer success',
  'Zendesk','Freshdesk','Intercom','Ticket triage','Conflict resolution','Customer retention','ServiceNow',
  // Finance, logistics, people and manufacturing
  'SAP','Tally','GST','Bookkeeping','Taxation','Budgeting','Forecasting','Bank reconciliation',
  'Accounts payable','Accounts receivable','Financial reporting','IFRS','QuickBooks','Audit planning',
  'Procurement','Inventory management','Demand planning','Fleet management','Supply chain management',
  'Logistics','Warehouse management','Vendor management','Lean manufacturing','Six Sigma','AutoCAD',
  'SolidWorks','CATIA','PLC programming','Quality assurance','Quality control','Workday','Payroll',
  'Talent acquisition','Recruitment','Employee onboarding','Employee relations','Training and development',
  'Instructional design','Curriculum development','Lesson planning','Clinical research','Medical coding',
];
export const professionTerms = [
  ...vocabulary.map(name => [name,[name.toLowerCase()]]),
  ['SEO',['seo','search engine optimization','search engine optimisation']],
  ['Google Analytics',['google analytics','google analytics 4','ga4']],
  ['A/B testing',['a/b testing','a/b tests','split testing']],
  ['Financial modelling',['financial modelling','financial modeling']],
  ['CRM',['crm','customer relationship management']],
  ['ERP',['erp','enterprise resource planning']],
  ['UX design',['ux design','user experience design']],
  ['UI design',['ui design','user interface design']],
  ['HRIS',['hris','human resources information system']],
  ['FP&A',['fp&a','financial planning and analysis']],
];
