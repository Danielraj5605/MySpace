"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlmanacMark } from "../almanac";

type Expense = { id: string; title: string; amount_paise: number; spent_on: string; worth_tag: string | null; note: string | null; source: string; removed_at: string | null };
type Task = { id: string; title: string; task_date: string; priority_slot: number | null; status: "open" | "done" | "dropped"; original_date: string };
type Category = { id: string; name: string };
const tabs = [["Today","/today"],["Month","/month"],["Money","/money"],["Review","/review"]] as const;
const localDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit" }).format(new Date());
const rupees = (paise: number) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(paise/100);

export default function TodayPage() {
  const [db,setDb]=useState<SupabaseClient>();
  const [userId,setUserId]=useState("");
  const [date,setDate]=useState(localDate());
  const [expenses,setExpenses]=useState<Expense[]>([]);
  const [tasks,setTasks]=useState<Task[]>([]);
  const [categories,setCategories]=useState<Category[]>([]);
  const [title,setTitle]=useState("");
  const [taskTitle,setTaskTitle]=useState("");
  const [amount,setAmount]=useState("");
  const [categoryId,setCategoryId]=useState("");
  const [tag,setTag]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const total=useMemo(()=>expenses.filter(e=>!e.removed_at).reduce((sum,e)=>sum+Number(e.amount_paise),0),[expenses]);

  useEffect(()=>{const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)return;const client=createClient(url,key);setDb(client);client.auth.getSession().then(({data})=>{if(!data.session){location.replace("/");return}setUserId(data.session.user.id)});},[]);
  async function load(){if(!db||!userId)return;const [e,t,c]=await Promise.all([db.from("expenses").select("id,title,amount_paise,spent_on,worth_tag,note,source,removed_at").eq("spent_on",date).is("removed_at",null).order("created_at",{ascending:false}),db.from("tasks").select("id,title,task_date,priority_slot,status,original_date").eq("task_date",date).neq("status","dropped").order("priority_slot",{ascending:true,nullsFirst:false}),db.from("categories").select("id,name").order("name")]);if(e.error||t.error||c.error){setError("Couldn’t load your day. Check your connection and try again.");return}setExpenses(e.data as Expense[]);setTasks(t.data as Task[]);setCategories(c.data as Category[])}
  useEffect(()=>{void load()},[db,userId,date]);
  async function addExpense(ev:FormEvent){ev.preventDefault();if(!db||!userId||busy)return;const parsed=parseQuick(title,amount);if(!parsed){setError("Enter an amount and description, like 180 swiggy.");return}setBusy(true);setError("");const r=await db.from("expenses").insert({user_id:userId,title:parsed.title,amount_paise:parsed.paise,spent_on:date,category_id:categoryId||null,worth_tag:tag||null});setBusy(false);if(r.error){setError("Couldn’t save that expense. Please try again.");return}setTitle("");setAmount("");setTag("");void load()}
  async function addTask(ev:FormEvent){ev.preventDefault();if(!db||!userId||!taskTitle.trim())return;setError("");const r=await db.from("tasks").insert({user_id:userId,title:taskTitle.trim(),task_date:date,original_date:date});if(r.error){setError(r.error.code==="23505"?"That priority slot is already taken.":"Couldn’t add that task.");return}setTaskTitle("");void load()}
  async function updateTask(task:Task,values:Partial<Task>){if(!db)return;const r=await db.from("tasks").update(values).eq("id",task.id);if(r.error){setError(r.error.code==="23505"?"You can choose up to three priorities per day.":"Couldn’t update that task.");return}void load()}
  async function removeExpense(expense:Expense){if(!db||expense.source!=="manual")return;const r=await db.from("expenses").delete().eq("id",expense.id);if(r.error){setError("Couldn’t delete that expense.");return}void load()}
  async function signOut(){await db?.auth.signOut({scope:"local"});location.replace("/")}

  return <main className="planner-shell"><header className="planner-header"><Link className="planner-brand" href="/today"><AlmanacMark small/>MySpace</Link><nav aria-label="Main navigation">{tabs.map(([name,path])=><Link key={path} href={path} aria-current={path==="/today"?"page":undefined}>{name}</Link>)}</nav><div className="planner-profile"><Link href="/settings">Settings</Link><button onClick={signOut}>Sign out</button></div></header><section className="planner-content"><div className="day-heading"><div><p className="eyebrow">YOUR DAYBOOK</p><h1>Today, <span>{new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Kolkata"}).format(new Date(date+"T12:00:00"))}</span></h1></div><label className="date-picker">Choose a day<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
  {error&&<p className="feedback" role="status">{error}</p>}
  <div className="today-grid"><section className="planner-card"><div className="card-heading"><div><p className="eyebrow">THE THREE THINGS</p><h2>Priorities & tasks</h2></div><span className="count-mark">{tasks.filter(t=>t.priority_slot&&t.status==="open").length}/3</span></div><form className="inline-entry" onSubmit={addTask}><input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="What needs doing?" aria-label="New task" required/><button>Add task</button></form><ul className="task-list">{tasks.map(task=><li key={task.id} className={task.status==="done"?"is-done":""}><button aria-label={task.status==="done"?"Mark task open":"Complete task"} className="check-button" onClick={()=>updateTask(task,{status:task.status==="done"?"open":"done",completed_at:task.status==="done"?null:new Date().toISOString()} as Partial<Task>)}>{task.status==="done"?"✓":""}</button><span>{task.title}</span><select aria-label={"Priority for "+task.title} value={task.priority_slot??""} onChange={e=>updateTask(task,{priority_slot:e.target.value?Number(e.target.value):null})}><option value="">—</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></li>)}{!tasks.length&&<li className="quiet-empty">A clear page. Add a task when one comes to mind.</li>}</ul></section>
  <section className="planner-card spending-card"><div className="card-heading"><div><p className="eyebrow">TODAY’S SPENDING</p><h2>{rupees(total)}</h2></div><Link href="/money">Money ↗</Link></div><form className="expense-entry" onSubmit={addExpense}><div className="quick-entry-row"><input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="₹ 180" aria-label="Amount in rupees" required/><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="swiggy" aria-label="Expense description" required/></div><div className="entry-options"><select aria-label="Category" value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select aria-label="Worth tag" value={tag} onChange={e=>setTag(e.target.value)}><option value="">Review later</option><option value="needed">Needed</option><option value="worth_it">Worth it</option><option value="regret">Regret</option></select><button disabled={busy}>{busy?"Saving…":"Add spend"}</button></div></form><ul className="expense-list">{expenses.map(e=><li key={e.id}><div><strong>{e.title}</strong><span>{e.worth_tag?.replace("_"," ")||"To review"}</span></div><b>{rupees(Number(e.amount_paise))}</b></li>)}{!expenses.length&&<li className="quiet-empty">Nothing spent here yet. Add an expense above.</li>}</ul></section></div>
  </section><footer className="planner-footer">Your day, kept in your hands.</footer></main>
}

function parseQuick(rawTitle:string,rawAmount:string):{title:string;paise:number}|null{let text=rawTitle.trim();let amountText=rawAmount.trim();if(!amountText){const match=text.match(/^(?:₹\s*)?(\d+(?:\.\d{1,2})?)\s+(.+)$/);if(!match)return null;amountText=match[1];text=match[2]}if(!/^\d+(?:\.\d{1,2})?$/.test(amountText)||!text)return null;const [rupeesPart,paisePart=""]=amountText.split(".");const paise=Number(rupeesPart)*100+Number((paisePart+"00").slice(0,2));return Number.isSafeInteger(paise)?{title:text,paise}:null}
