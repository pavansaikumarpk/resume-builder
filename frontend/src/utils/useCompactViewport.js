import {useEffect,useState} from 'react';
export function useCompactViewport(){
 const query='(max-width: 1023px)';
 const [compact,setCompact]=useState(()=>typeof window!=='undefined'&&window.matchMedia(query).matches);
 useEffect(()=>{
  const media=window.matchMedia(query),update=()=>setCompact(media.matches);
  update();
  if(media.addEventListener){media.addEventListener('change',update);return()=>media.removeEventListener('change',update);}
  media.addListener(update);return()=>media.removeListener(update);
 },[]);
 return compact;
}
