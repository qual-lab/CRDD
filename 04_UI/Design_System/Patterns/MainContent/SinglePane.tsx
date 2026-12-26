/** Main Content / Single Pane。Base を受け継ぎ、領域を一つにする。全幅と幅制限を選べ、狭い幅でも見せ方を変えない。 */
export function SinglePane({limit=false,center=false,children}:{limit?:boolean;center?:boolean;children:React.ReactNode}){
 return <section className="single-pane" data-limit={limit} data-center={center}>{children}</section>
}
