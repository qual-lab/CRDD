import {useRef,useLayoutEffect,type ReactNode} from 'react'
/** Menu は項目の並び・間隔・キーボードでの移動を持つ。開閉・外枠・Esc・押した操作への戻りは押す側（Popover）が持つ。
 *  浮く面の中で開いたときだけ、最初の焦点を置く：現在値の項目があればそれ、なければ最初の有効な項目（先頭が管理などのコマンドでも現在値を優先する）。
 *  上下・Home・End は無効な項目を飛ばす。焦点がないところからの下は先頭、上は末尾。全項目が無効なら焦点を置かない。 */
export function Menu({children}:{children:ReactNode}){
 const root=useRef<HTMLDivElement>(null)
 const buttons=()=>Array.from(root.current!.querySelectorAll<HTMLButtonElement>('button:enabled'))
 useLayoutEffect(()=>{if(!root.current?.closest("[role=dialog], .options:not([data-pinned])"))return
  const a=buttons();(a.find(b=>b.getAttribute('aria-current')==='true')??a[0])?.focus({preventScroll:true})},[])
 return <div className="cmd-menu" ref={root} onKeyDown={e=>{
 if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
 const a=buttons();if(!a.length)return
 e.preventDefault();const at=a.indexOf(document.activeElement as HTMLButtonElement),down=e.key==='ArrowDown'
 a[e.key==='Home'?0:e.key==='End'?a.length-1:at<0?(down?0:a.length-1):(at+(down?1:-1)+a.length)%a.length]?.focus()
 }}>{children}</div>
}
