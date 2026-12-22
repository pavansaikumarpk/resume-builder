// Separate provider-side structured generation failures from invalid candidate input.
function isStructuredProviderFailure(error){
 const status=error?.response?.status;
 if(status!==400&&status!==422)return false;
 const detail=error.response?.data?.error;
 const code=typeof detail?.code==='string'?detail.code.toLowerCase():'';
 const message=typeof detail?.message==='string'?detail.message:'';
 return ['json_validate_failed','json_schema_validation_failed','invalid_json','invalid_response_format','schema_validation_failed'].includes(code)||
  /(?:failed to generate (?:valid )?json|json (?:schema|validation).*(?:fail|invalid|unsupported)|response.format.*(?:json.schema|not supported|invalid)|structured output.*(?:fail|not supported|invalid))/i.test(message);
}

// The provider's compatibility JSON mode is not a relaxation of our contract.
// Only the bounded subset of JSON Schema used by the checked-in schemas is
// accepted. Exact source IDs, factual checks and independent verification still
// run in the recommendation engine after this structural check.
function matchesStructuredSchema(value,schema,depth=0){
 if(!schema||depth>20)return false;
 if(Array.isArray(schema.enum)&&!schema.enum.includes(value))return false;
 switch(schema.type){
  case 'string':return typeof value==='string'&&value.length<=25000;
  case 'boolean':return typeof value==='boolean';
  case 'integer':return Number.isSafeInteger(value)&&(schema.minimum===undefined||value>=schema.minimum)&&(schema.maximum===undefined||value<=schema.maximum);
  case 'number':return typeof value==='number'&&Number.isFinite(value)&&(schema.minimum===undefined||value>=schema.minimum)&&(schema.maximum===undefined||value<=schema.maximum);
  case 'array':return Array.isArray(value)&&value.length<=1000&&(schema.minItems===undefined||value.length>=schema.minItems)&&(schema.maxItems===undefined||value.length<=schema.maxItems)&&value.every(v=>matchesStructuredSchema(v,schema.items,depth+1));
  case 'object':{
   if(!value||typeof value!=='object'||Array.isArray(value))return false;
   const properties=schema.properties||{};
   if((schema.required||[]).some(k=>!Object.hasOwn(value,k)))return false;
   return Object.entries(value).every(([k,v])=>Object.hasOwn(properties,k)?matchesStructuredSchema(v,properties[k],depth+1):schema.additionalProperties!==false);
  }
  default:return false;
 }
}
module.exports={isStructuredProviderFailure,matchesStructuredSchema};
