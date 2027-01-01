import {createRoot} from 'react-dom/client'
import {Workspace} from './app/workspace'
import './app/globals.css'
declare global {interface Window {computer:{inspect:(business:string,run:string)=>Promise<string>,open:(business?:string,tab?:number)=>void}}}
createRoot(document.getElementById('root')!).render(<Workspace/>)
