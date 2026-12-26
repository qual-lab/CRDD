// 配布時の例。実利用時は分類・公開キー・用途を下位のカタログから生成する。
window.visualPages=[
 ['guidelines','','Guidelines','Guidelines/index.html'],
 ['concept','guidelines','デザインコンセプト','design_system.html'],
 ['structure','guidelines','デザインシステムの構造','Guidelines/structure.html'],
 ['layout','guidelines','画面構成','Guidelines/layout.html'],
 ['map','guidelines','パターン構成図','Guidelines/map.html'],
 ['responsive','guidelines','レスポンシブ設計','Guidelines/responsive.html'],
 ['principles','guidelines','共通設計原則','Guidelines/usage.html'],
 ['brand','guidelines','ブランドとテーマ','Guidelines/brand.html'],
 ['combinations','guidelines','見え方の比較','Guidelines/combinations.html'],
 ['patterns','','Patterns','Patterns/index.html'],
 ['MainContent','patterns','Main Content','Patterns/MainContent/main_content.html',['Checkbox']],
 ['components','','Components','Components/index.html'],
 ['Checkbox','components','Checkbox','Components/Checkbox/checkbox.html'],
 ["tokens","","Tokens","Tokens/index.html"],
 ["primitive","tokens","Primitive","Tokens/primitive.html"],
 ["semantic","tokens","Semantic","Tokens/semantic.html"],
 ["icons","","Icons","Assets/icons.html"]
].map(([id,parent,name,path,uses=[]],order)=>({id,parent,name,path,uses,order,kind:id}))
