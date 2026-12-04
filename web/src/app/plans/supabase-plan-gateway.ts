import { inject, Injectable } from '@angular/core';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { PlanGateway, PlanInfo, toPlanInfo } from './plan-gateway';

@Injectable({ providedIn: 'root' })
export class SupabasePlanGateway implements PlanGateway {
  private readonly connection = inject(SupabaseConnection);

  async load(): Promise<PlanInfo> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    // The view already decides whether Pro has expired, and only shows this account's row.
    const { data, error } = await client.from('my_plan').select('plan, expires_at').single();
    if (error) throw error;
    return toPlanInfo(data);
  }
}
