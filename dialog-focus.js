import {useEffect,useRef} from "react";

// Restore focus to the opener, keep keyboard navigation inside a modal, and
// handle Escape without allowing an in-progress form submission to be closed.
export function useDialogFocus(open, onClose) {
  const ref=useRef(null);
  const close=useRef(onClose);
  close.current=onClose;
  useEffect(()=>{
    if (!open || !ref.current) return;
    const node=ref.current, previous=document.activeElement;
    const focusables=()=>[...node.querySelectorAll('button:not(:disabled), [href], input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')].filter(el=>el.getClientRects().length);
    const initial=node.querySelector('input:not(:disabled)') || focusables()[0] || node;
    initial.focus();
    const handler=e=>{
      if(e.key==="Escape"){e.preventDefault();close.current();return;}
      if(e.key!=="Tab")return;
      const list=focusables(), first=list[0], last=list.at(-1);
      if(!first){e.preventDefault();node.focus();return;}
      if(e.shiftKey && (document.activeElement===first || !node.contains(document.activeElement))){e.preventDefault();last.focus();}
      else if(!e.shiftKey && (document.activeElement===last || !node.contains(document.activeElement))){e.preventDefault();first.focus();}
    };
    document.addEventListener("keydown",handler);
    return ()=>{
      document.removeEventListener("keydown",handler);
      if(previous?.isConnected)previous.focus();
    };
  },[open]);
  return ref;
}
