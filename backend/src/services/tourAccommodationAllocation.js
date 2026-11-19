// Amounts are allocated in cents. The primary channel fills the tour first,
// then company-booked accommodation; the secondary channel fills what remains.
// Lines supplied here must already reflect any separately handled deductions.
export function allocateTourAccommodation(lines,primary,secondary){
  const toCents=value=>Math.max(0,Math.round(Number(value||0)*100));
  const capacities=lines.map(line=>toCents(line.amount));
  let primaryLeft=toCents(primary?.amount),secondaryLeft=toCents(secondary?.amount);
  const output=[];
  for(let index=0;index<lines.length;index++){
    const line=lines[index],capacity=capacities[index],first=Math.min(capacity,primaryLeft);primaryLeft-=first;
    let remaining=capacity-first;const second=secondary?.method?Math.min(remaining,secondaryLeft):0;secondaryLeft-=second;remaining-=second;
    if(first)output.push({...line,amount:first/100,paymentMethod:primary?.method||''});
    if(second)output.push({...line,amount:second/100,paymentMethod:secondary.method});
    // Preserve the existing policy: an unallocated remainder belongs to primary.
    if(remaining)output.push({...line,amount:remaining/100,paymentMethod:primary?.method||''});
  }
  return output;
}
