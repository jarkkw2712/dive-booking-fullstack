import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { supabaseAdmin } from "../services/supabase.js";
import { buildPrintCenterReport } from "../services/reportService.js";
import { can } from "../services/permissionViews.js";

const router=express.Router();
router.use(requireAuth);
const dailyPermissions=["printCounterReport","printDailyReport"];
const reportPermissions={
  register_summary:dailyPermissions,register_summary_range:dailyPermissions,front_charge:dailyPermissions,receipt_summary:dailyPermissions,equipment_summary:dailyPermissions,equipment_summary_range:dailyPermissions,upcoming_tent:dailyPermissions,
  counter:dailyPermissions,boat:["printBoatReport","printDailyReport"],island:["addIslandAddOn","printBoatReport","printDailyReport"],
  insurance:["printInsuranceReport"],driver:dailyPermissions,management:["printManagementReport"],
  tour_expense_reference:dailyPermissions,tent_fee_reference:dailyPermissions,van_daily_reference:dailyPermissions,van_work_order_reference:dailyPermissions,songthaew_work_order_reference:dailyPermissions,
  package_cost_reference:dailyPermissions,boat_tent_reference:dailyPermissions,
  agent_reference:dailyPermissions,customer_travel_daily_reference:dailyPermissions,
  tour_monthly_reference:dailyPermissions,van_monthly_reference:dailyPermissions
};
const paymentReportTypes=new Set(["receipt_summary","tour_expense_reference","van_daily_reference","van_work_order_reference","tour_monthly_reference","van_monthly_reference","boat_tent_reference"]);
const nonFinancialReportTypes=new Set(["boat","island","insurance","driver","customer_travel_daily_reference","register_summary","register_summary_range","front_charge","songthaew_work_order_reference","upcoming_tent"]);
async function creditSettlementsForDate(date){
  const result=[];
  for(let offset=0;;offset+=1000){
    const query=()=>supabaseAdmin.from("booking_credit_settlements").select("settlement_date,origin_travel_date,payment_type,amount,bookings!inner(booking_code)").eq("settlement_date",date);
    let {data,error}=await query().is("voided_at",null).order("settlement_id").range(offset,offset+999);
    if(error&&["42703","PGRST204"].includes(error.code)&&/voided_at/i.test(error.message||""))({data,error}=await query().order("settlement_id").range(offset,offset+999));
    if(error)throw error;
    for(const row of data||[])result.push({bookingCode:row.bookings?.booking_code,date:row.settlement_date,originTravelDate:row.origin_travel_date,paymentType:row.payment_type,amount:row.amount});
    if(!data||data.length<1000)break;
  }
  return result;
}

router.get("/print-center",async(req,res)=>{
  try{
    const {date,type,to}=req.query;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date||"")))return res.status(400).json({error:"Valid date is required"});
    if(to&&!/^\d{4}-\d{2}-\d{2}$/.test(String(to)))return res.status(400).json({error:"Valid end date is required"});
    if(!reportPermissions[type])return res.status(400).json({error:"Invalid report type"});
    if(type==="equipment_summary_range"&&(Date.parse(`${to||date}T00:00:00Z`)-Date.parse(`${date}T00:00:00Z`))/86400000>=366)return res.status(400).json({error:"รายงานอุปกรณ์รองรับช่วงวันที่ไม่เกิน 366 วัน"});
    if(req.user?.role!=="admin"&&!reportPermissions[type].some(permission=>req.user?.permissions?.[permission]))return res.status(403).json({error:"Permission denied for this report"});
    if(!nonFinancialReportTypes.has(type)&&!can(req.user,"viewMoney"))return res.status(403).json({error:"Permission denied: viewMoney"});
    let bookingResult=await supabaseAdmin.rpc("list_bookings_json_v29");
    if(["PGRST202","42883"].includes(bookingResult.error?.code))bookingResult=await supabaseAdmin.rpc("list_bookings_json_v27");
    if(["PGRST202","42883"].includes(bookingResult.error?.code))bookingResult=await supabaseAdmin.rpc("list_bookings_json_v26");
    if(["PGRST202","42883"].includes(bookingResult.error?.code))bookingResult=await supabaseAdmin.rpc("list_bookings_json_v25");
    if(["PGRST202","42883"].includes(bookingResult.error?.code))bookingResult=await supabaseAdmin.rpc("list_bookings_json_v24");
    if(["PGRST202","42883"].includes(bookingResult.error?.code))bookingResult=await supabaseAdmin.rpc("list_bookings_json_v23");
    if(["PGRST202","42883"].includes(bookingResult.error?.code))bookingResult=await supabaseAdmin.rpc("list_bookings_json_v22");
    const financialResult=type==="management"?await supabaseAdmin.from("v_financial_outstanding").select("booking_code,net_cash_received,outstanding_amount"):{data:[],error:null};
    const expenseResult=type==="management"?await supabaseAdmin.from("v_current_daily_operating_expenses").select("expense_date,category_code,category_name_snapshot,qty,unit_price,amount,revision,created_by").gte("expense_date",date).lte("expense_date",to||date):{data:[],error:null};
    const addOnMasterResult=["management","receipt_summary","equipment_summary","equipment_summary_range"].includes(type)?await supabaseAdmin.from("master_addons").select("*").eq("active_flag",true).order("sort_order"):{data:[],error:null};
    const islandAddOnMasterResult=type==="receipt_summary"?await supabaseAdmin.from("master_island_addons").select("*").eq("active_flag",true).order("sort_order"):{data:[],error:null};
    const accommodationMasterResult=["management","receipt_summary"].includes(type)?await supabaseAdmin.from("master_accommodations").select("*").eq("active_flag",true).order("sort_order"):{data:[],error:null};
    const paymentResult=["equipment_summary","equipment_summary_range"].includes(type)||paymentReportTypes.has(type)?await supabaseAdmin.from("master_payment_methods").select("method_id,method_name,payment_type,default_general,default_equipment,default_island,default_transport,active_flag,sort_order").order("sort_order"):{data:[],error:null};
    const agentMasterResult=type==="agent_reference"?await supabaseAdmin.from("master_agents").select("agent_id,agent_name,sort_order").order("sort_order"):{data:[],error:null};
    const transportationMasterResult=type==="receipt_summary"?await supabaseAdmin.from("master_transportation_methods").select("*").eq("active_flag",true).order("sort_order"):["van_daily_reference","van_work_order_reference","songthaew_work_order_reference","van_monthly_reference"].includes(type)?await supabaseAdmin.from("master_transportation_methods").select("method_id,method_name"):type==="customer_travel_daily_reference"?await supabaseAdmin.from("master_transportation_methods").select("method_id,method_name,sort_order").order("sort_order"):{data:[],error:null};
    const packageCostResult=type==="package_cost_reference"?await supabaseAdmin.from("master_package_cost_rates").select("*").eq("active_flag",true).order("sort_order"):{data:[],error:null};
    const programMasterResult=type==="boat_tent_reference"?await supabaseAdmin.from("master_programs").select("program_id,default_price").eq("program_id","boat_ticket"):{data:[],error:null};
    const creditSettlements=type==="receipt_summary"?await creditSettlementsForDate(date):[];
    for(const result of [bookingResult,financialResult,expenseResult,addOnMasterResult,islandAddOnMasterResult,accommodationMasterResult,paymentResult,agentMasterResult,transportationMasterResult,packageCostResult,programMasterResult])if(result.error)throw result.error;
    const dailyOnly=["register_summary","front_charge","receipt_summary","equipment_summary","customer_travel_daily_reference","package_cost_reference","boat_tent_reference"].includes(type);
    res.json(buildPrintCenterReport({bookings:bookingResult.data||[],financialRows:financialResult.data||[],expenseRows:expenseResult.data||[],paymentMethods:paymentResult.data||[],masterPrograms:programMasterResult.data||[],masterAddOns:addOnMasterResult.data||[],masterIslandAddOns:islandAddOnMasterResult.data||[],masterAccommodations:accommodationMasterResult.data||[],masterAgents:agentMasterResult.data||[],transportationMethods:transportationMasterResult.data||[],packageCostRates:packageCostResult.data||[],creditSettlements,date,toDate:dailyOnly?date:(to||date),type}));
  }catch(error){console.error("Print center report failed",error);res.status(500).json({error:error.message})}
});

export default router;
