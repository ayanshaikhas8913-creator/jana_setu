import type {Query} from './database'

// Share only overlapping public reads for this city's database.
export function cityOverview(db:Query){
  let pending:Promise<Record<string,unknown>[]>|undefined
  return ()=>pending??=db.query(`SELECT department,ward,count(*)::int total,sum(reporters)::int reports,
    count(*) FILTER(WHERE state='Resolved')::int resolved,
    count(*) FILTER(WHERE state<>'Resolved' AND due_at<now())::int overdue,
    count(previous_code)::int repeat FROM cases GROUP BY department,ward ORDER BY department,ward`)
    .then(result=>result.rows)
    .finally(()=>{pending=undefined})
}
