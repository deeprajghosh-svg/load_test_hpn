import { APIRequestContext } from '@playwright/test';

export interface AuthResponse {
  token: string;
  companyId?: number | string;
  groupId?: number | string;
  groupName?: string;
  user?: any;
}

export class LeadApiHelper {
  private baseUrl: string;

  constructor(baseUrl: string = process.env.BASE_URL || 'https://backend-api-a5c3evhccbhqbsfj.a03.azurefd.net') {
    this.baseUrl = baseUrl;
  }

  /** Step 1 & 2: Login via API and verify OTP to retrieve Access Token and Company ID */
  async loginAndGetToken(
    apiContext: APIRequestContext,
    email: string,
    pass: string,
    otp: string = '733702'
  ): Promise<AuthResponse> {
    console.log(`\n🌐 [API Auth] Logging in via API for: ${email}`);

    // Step 1: Login credentials
    const loginRes = await apiContext.post(`${this.baseUrl}/v1/auth/login`, {
      data: { email, password: pass },
      headers: { 'Content-Type': 'application/json' },
    });

    if (!loginRes.ok() && loginRes.status() !== 201 && loginRes.status() !== 200) {
      const errText = await loginRes.text().catch(() => '');
      console.warn(`  ⚠️ API Step 1 login status ${loginRes.status()}: ${errText}`);
    }

    // Step 2: Verify OTP
    const verifyRes = await apiContext.post(`${this.baseUrl}/v1/auth/verify-otp`, {
      data: { email, otp },
      headers: { 'Content-Type': 'application/json' },
    });

    const verifyBody = await verifyRes.json().catch(() => ({}));
    console.log(`  🔑 Verification API status ${verifyRes.status()}`);

    const data = verifyBody.data || verifyBody;

    const token =
      data.accessToken ||
      data.token ||
      verifyBody.accessToken ||
      '';

    let companyId =
      data.company?.[0]?.id ||
      data.groups?.[0]?.company?.companyId ||
      data.companyId ||
      data.user?.companyId ||
      verifyBody.companyId;

    // Decode JWT payload for companyId fallback if missing from response body
    if (!companyId && token && token.includes('.')) {
      try {
        const payloadBase64 = token.split('.')[1];
        const payloadJson = JSON.parse(Buffer.from(payloadBase64, 'base64').toString('utf-8'));
        companyId = payloadJson.companyId || payloadJson.cid || payloadJson.company_id || payloadJson.company || payloadJson.id;
      } catch (e) {
        // payload decode fallback
      }
    }

    let groupId =
      data.groups?.[0]?.groupId ||
      data.groups?.[0]?.id ||
      data.user?.groupId ||
      verifyBody.groupId;

    const groupName = data.groups?.[0]?.groupName || '';

    if (!token) {
      throw new Error(`Failed to obtain access token for ${email}: ${JSON.stringify(verifyBody)}`);
    }

    console.log(`  ✅ API token retrieved for ${email} (Company ID: ${companyId || 'N/A'}, Group ID: ${groupId || 'N/A'})`);
    return { token, companyId, groupId, groupName, user: data.user };
  }

  /** Decline an offered lead via API */
  async declineLead(
    apiContext: APIRequestContext,
    token: string,
    leadId: number | string,
    companyId?: number | string
  ): Promise<{ status: number; body: any }> {
    const numericCompanyId = typeof companyId === 'string' ? parseInt(companyId, 10) || companyId : companyId;
    console.log(`\n❌ [API] Declining lead ID #${leadId} for Company ID: ${numericCompanyId || 'N/A'}`);
    
    const bodyPayload: any = {};
    if (numericCompanyId) {
      bodyPayload.companyId = numericCompanyId;
      bodyPayload.reason = 'Automation test decline';
    }

    const res = await apiContext.post(`${this.baseUrl}/v1/company/lead/${leadId}/decline`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      data: bodyPayload,
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok()) {
      console.warn(`  ⚠️ Decline API returned HTTP ${res.status()}: ${JSON.stringify(body)}`);
    } else {
      console.log(`  ✅ Lead ID #${leadId} declined successfully by Company #${numericCompanyId}: ${JSON.stringify(body)}`);
    }
    return { status: res.status(), body };
  }

  /** Accept an offered lead via API */
  async acceptLead(
    apiContext: APIRequestContext,
    token: string,
    leadId: number | string,
    companyId?: number | string
  ): Promise<{ status: number; body: any }> {
    const numericCompanyId = typeof companyId === 'string' ? parseInt(companyId, 10) || companyId : companyId;
    console.log(`\n✅ [API] Accepting lead ID #${leadId} for Company ID: ${numericCompanyId || 'N/A'}`);

    const bodyPayload: any = {};
    if (numericCompanyId) {
      bodyPayload.companyId = numericCompanyId;
    }

    const res = await apiContext.post(`${this.baseUrl}/v1/company/lead/${leadId}/accept`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      data: bodyPayload,
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok()) {
      console.warn(`  ⚠️ Accept API returned HTTP ${res.status()}: ${JSON.stringify(body)}`);
    } else {
      console.log(`  🎉 Lead ID #${leadId} accepted successfully by Company #${numericCompanyId}: ${JSON.stringify(body)}`);
    }
    return { status: res.status(), body };
  }

  /** Fetch latest leads for a company to discover active lead ID */
  async getLatestLeadId(
    apiContext: APIRequestContext,
    token: string,
    companyId?: number | string,
    matchHomeowner?: string
  ): Promise<number | null> {
    const numericCompanyId = typeof companyId === 'string' ? parseInt(companyId, 10) || companyId : companyId;
    console.log(`\n🔍 [API] Querying latest leads for company ID: ${numericCompanyId || 'current'}${matchHomeowner ? ` (matching "${matchHomeowner}")` : ''}`);
    const url = numericCompanyId
      ? `${this.baseUrl}/v1/company/lead/list-web?companyId=${numericCompanyId}`
      : `${this.baseUrl}/v1/company/lead/list-web`;

    const res = await apiContext.get(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok()) {
      console.warn(`  ⚠️ Lead list API status ${res.status()}`);
      return null;
    }

    const body = await res.json().catch(() => ({}));
    const leads: any[] =
      body.data?.data ||
      body.data ||
      body.createdLeads?.data ||
      body.referredLeads?.data ||
      (Array.isArray(body) ? body : []);

    if (leads.length > 0) {
      let matchedLead: any = null;
      if (matchHomeowner) {
        matchedLead = leads.find((l: any) =>
          l.homeowner?.name?.toLowerCase().includes(matchHomeowner.toLowerCase()) ||
          `${l.homeowner?.firstName} ${l.homeowner?.lastName}`.toLowerCase().includes(matchHomeowner.toLowerCase())
        );
      }
      if (!matchedLead) {
        matchedLead = leads.find((l: any) => l.status === 'OFFERED' || l.status === 'CASCADING') || leads[0];
      }

      const id = matchedLead?.id || matchedLead?.leadId;
      console.log(`  📌 Found target lead ID: ${id} (Status: ${matchedLead?.status}, Homeowner: ${matchedLead?.homeowner?.name || 'N/A'})`);
      return id || null;
    }

    return null;
  }

  /**
   * Dispute an accepted lead via Admin complete API (PATCH /v1/admin/lead/{leadId}/complete)
   */
  async disputeLeadAsAdmin(
    apiContext: APIRequestContext,
    adminToken: string,
    leadId: number | string,
    statusNote: string = 'Disputed by test automation'
  ): Promise<{ status: number; body: any }> {
    console.log(`\n⚖️ [API Admin] Disputing lead ID #${leadId} via /v1/admin/lead/${leadId}/complete...`);
    const res = await apiContext.patch(`${this.baseUrl}/v1/admin/lead/${leadId}/complete`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      data: {
        status: 'DISPUTED',
        statusNote,
      },
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok()) {
      console.warn(`  ⚠️ Admin dispute API returned HTTP ${res.status()}: ${JSON.stringify(body)}`);
    } else {
      console.log(`  ✅ Lead ID #${leadId} marked as DISPUTED: ${JSON.stringify(body)}`);
    }
    return { status: res.status(), body };
  }

  /**
   * Complete a lead via Admin complete API (PATCH /v1/admin/lead/{leadId}/complete)
   */
  async completeLeadAsAdmin(
    apiContext: APIRequestContext,
    adminToken: string,
    leadId: number | string,
    statusNote: string = 'Completed by admin'
  ): Promise<{ status: number; body: any }> {
    console.log(`\n🏁 [API Admin] Completing lead ID #${leadId} via /v1/admin/lead/${leadId}/complete...`);
    const res = await apiContext.patch(`${this.baseUrl}/v1/admin/lead/${leadId}/complete`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      data: {
        status: 'COMPLETED',
        statusNote,
      },
    });

    const body = await res.json().catch(() => ({}));
    return { status: res.status(), body };
  }

  /**
   * Get all dispute reasons (GET /v1/dispute-reasons)
   */
  async getDisputeReasons(
    apiContext: APIRequestContext,
    token: string
  ): Promise<any[]> {
    const res = await apiContext.get(`${this.baseUrl}/v1/dispute-reasons`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => ({}));
    return body.data || (Array.isArray(body) ? body : []);
  }

  /**
   * Dispute an accepted lead as Contractor (PATCH /v1/company/lead/{leadId}/status with status: 'DISPUTED')
   */
  async disputeLeadAsContractor(
    apiContext: APIRequestContext,
    token: string,
    leadId: number | string,
    companyId: number | string,
    reasonId: number = 1,
    description: string = 'Contractor dispute'
  ): Promise<{ status: number; body: any }> {
    const numericCompanyId = typeof companyId === 'string' ? parseInt(companyId, 10) || companyId : companyId;
    console.log(`\n⚖️ [API Contractor] Disputing lead ID #${leadId} for Company ID: ${numericCompanyId} (Reason ID: ${reasonId})...`);
    
    const res = await apiContext.patch(`${this.baseUrl}/v1/company/lead/${leadId}/status`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      data: {
        companyId: numericCompanyId,
        status: 'DISPUTED',
        description: description.slice(0, 20),
        reasonId: Number(reasonId),
      },
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok()) {
      console.warn(`  ⚠️ Contractor dispute API returned HTTP ${res.status()}: ${JSON.stringify(body)}`);
    } else {
      console.log(`  ✅ Lead ID #${leadId} successfully disputed by Contractor: ${JSON.stringify(body)}`);
    }
    return { status: res.status(), body };
  }

  /**
   * Create a new lead via API (POST /v1/company/lead)
   */
  async createLead(
    apiContext: APIRequestContext,
    token: string,
    leadPayload: {
      submittedByCompanyId: number;
      groupId: number;
      tradeId: number;
      urgency: string;
      firstName: string;
      lastName: string;
      phoneNumber: string;
      propertyAddress: string;
      zipCode: string;
      referToCompanyId?: number;
      additionalDetails?: string;
      consent?: boolean;
    }
  ): Promise<{ status: number; body: any }> {
    console.log(`\n📝 [API] Creating lead for Group #${leadPayload.groupId}, Trade #${leadPayload.tradeId}, Refer to Company #${leadPayload.referToCompanyId || 'N/A'}...`);
    const res = await apiContext.post(`${this.baseUrl}/v1/company/lead`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      data: {
        consent: true,
        ...leadPayload,
      },
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok()) {
      console.warn(`  ⚠️ Create Lead API returned HTTP ${res.status()}: ${JSON.stringify(body)}`);
    } else {
      console.log(`  🎉 Lead created successfully! ID: ${body.data?.id || body.id || JSON.stringify(body)}`);
    }
    return { status: res.status(), body };
  }

  /**
   * Get contractor's group management details to retrieve groupTradeId (GET /v1/company/group-management)
   */
  async getGroupManagement(
    apiContext: APIRequestContext,
    token: string
  ): Promise<any> {
    const res = await apiContext.get(`${this.baseUrl}/v1/company/group-management`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => ({}));
    return body.data || body;
  }

  /**
   * Get Created Leads list (GET /v1/company/lead/created-list)
   */
  async getCreatedList(
    apiContext: APIRequestContext,
    token: string,
    companyId: number | string,
    groupTradeId: number | string
  ): Promise<{ status: number; body: any }> {
    const url = `${this.baseUrl}/v1/company/lead/created-list?companyId=${companyId}&groupTradeId=${groupTradeId}`;
    const res = await apiContext.get(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status(), body };
  }

  /**
   * Get Received Leads list (GET /v1/company/lead/received-list)
   */
  async getReceivedList(
    apiContext: APIRequestContext,
    token: string,
    companyId: number | string,
    groupTradeId: number | string
  ): Promise<{ status: number; body: any }> {
    const url = `${this.baseUrl}/v1/company/lead/received-list?companyId=${companyId}&groupTradeId=${groupTradeId}`;
    const res = await apiContext.get(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status(), body };
  }

  /**
   * Get Accepted Leads list (GET /v1/company/lead/accepted-list)
   */
  async getAcceptedList(
    apiContext: APIRequestContext,
    token: string,
    companyId: number | string,
    groupTradeId: number | string
  ): Promise<{ status: number; body: any }> {
    const url = `${this.baseUrl}/v1/company/lead/accepted-list?companyId=${companyId}&groupTradeId=${groupTradeId}`;
    const res = await apiContext.get(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status(), body };
  }
}


