targetScope = 'resourceGroup'

@description('Azure region for the Static Web App control plane (static assets are served globally from edge nodes).')
@allowed([
  'westeurope'
  'eastus2'
  'centralus'
  'westus2'
  'eastasia'
])
param location string = 'eastus2'

@description('Azure region for UK-resident supporting resources (Storage, Log Analytics, Application Insights).')
param rgLocation string = resourceGroup().location

@description('Name of the Azure Static Web App.')
param siteName string = 'swa-ethan-portfolio'

@description('Globally unique name for the Azure Communication Services resource.')
param acsName string = 'acs-ethan-portfolio'

@description('Globally unique name for the Email Communication Service resource.')
param emailServiceName string = 'acsemail-ethan-portfolio'

@description('Globally unique Storage Account name for contact lead backup (Table Storage).')
@minLength(3)
@maxLength(24)
param storageAccountName string = 'stethanportfoliouk'

@description('Log Analytics workspace name.')
param logAnalyticsName string = 'law-ethan-portfolio'

@description('Application Insights component name.')
param appInsightsName string = 'appi-ethan-portfolio'

@description('Data residency location for Azure Communication Services.')
param acsDataLocation string = 'UK'

@description('Static Web App SKU tier.')
@allowed([
  'Free'
  'Standard'
])
param skuName string = 'Free'

@description('Private inbox address that receives contact form enquiries (stored only in SWA app settings).')
@secure()
param contactRecipientEmail string

@description('Optional resource tags applied to all resources.')
param tags object = {}

var tableName = 'contactleads'
var rateLimitTableName = 'ratelimits'
var siteEndpoint = 'https://${staticWebApp.properties.defaultHostname}/'
var hiddenLinkTag = {
  'hidden-link:${appInsights.id}': 'Resource'
}

resource emailService 'Microsoft.Communication/emailServices@2025-09-01' = {
  name: emailServiceName
  location: 'global'
  tags: tags
  properties: {
    dataLocation: acsDataLocation
  }
}

resource emailDomain 'Microsoft.Communication/emailServices/domains@2025-09-01' = {
  parent: emailService
  name: 'AzureManagedDomain'
  location: 'global'
  tags: tags
  properties: {
    domainManagement: 'AzureManaged'
    userEngagementTracking: 'Disabled'
  }
}

resource acs 'Microsoft.Communication/communicationServices@2025-09-01' = {
  name: acsName
  location: 'global'
  tags: tags
  properties: {
    dataLocation: acsDataLocation
    linkedDomains: [
      emailDomain.id
    ]
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2025-01-01' = {
  name: storageAccountName
  location: rgLocation
  tags: tags
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
  }
}

resource tableService 'Microsoft.Storage/storageAccounts/tableServices@2025-01-01' = {
  parent: storage
  name: 'default'
}

resource leadsTable 'Microsoft.Storage/storageAccounts/tableServices/tables@2025-01-01' = {
  parent: tableService
  name: tableName
}

resource rateLimitsTable 'Microsoft.Storage/storageAccounts/tableServices/tables@2025-01-01' = {
  parent: tableService
  name: rateLimitTableName
}

resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2025-07-01' = {
  name: logAnalyticsName
  location: rgLocation
  tags: tags
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: appInsightsName
  location: rgLocation
  tags: tags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logAnalytics.id
  }
}

resource staticWebApp 'Microsoft.Web/staticSites@2025-03-01' = {
  name: siteName
  location: location
  tags: tags
  sku: {
    name: skuName
    tier: skuName
  }
  properties: {
    allowConfigFileUpdates: true
    stagingEnvironmentPolicy: 'Enabled'
  }
}

var storageConnectionString = 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'

resource staticWebAppSettings 'Microsoft.Web/staticSites/config@2025-03-01' = {
  parent: staticWebApp
  name: 'appsettings'
  properties: {
    COMMUNICATION_SERVICES_CONNECTION_STRING: acs.listKeys().primaryConnectionString
    ACS_SENDER_ADDRESS: 'DoNotReply@${emailDomain.properties.mailFromSenderDomain}'
    CONTACT_RECIPIENT_EMAIL: contactRecipientEmail
    CONTACT_LEADS_STORAGE_CONNECTION_STRING: storageConnectionString
    CONTACT_LEADS_TABLE_NAME: leadsTable.name
    CONTACT_RATE_LIMIT_TABLE_NAME: rateLimitsTable.name
    APPLICATIONINSIGHTS_CONNECTION_STRING: appInsights.properties.ConnectionString
  }
}

resource actionGroup 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'ag-ethan-portfolio'
  location: 'global'
  tags: tags
  properties: {
    groupShortName: 'RockAuto'
    enabled: true
    emailReceivers: [
      {
        name: 'owner-email'
        emailAddress: contactRecipientEmail
        useCommonAlertSchema: true
      }
    ]
  }
}

resource contactApiFailureAlert 'Microsoft.Insights/metricAlerts@2026-01-01' = {
  name: 'alert-contact-api-failures'
  location: 'global'
  tags: tags
  properties: {
    description: 'Fires when failed requests recorded in Application Insights exceed 2 over 5 minutes.'
    severity: 2
    enabled: true
    scopes: [
      appInsights.id
    ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT5M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'FailedRequests'
          criterionType: 'StaticThresholdCriterion'
          metricName: 'requests/failed'
          operator: 'GreaterThan'
          threshold: 2
          timeAggregation: 'Count'
        }
      ]
    }
    actions: [
      {
        actionGroupId: actionGroup.id
      }
    ]
  }
}

resource availabilityTest 'Microsoft.Insights/webtests@2022-06-15' = {
  name: 'webtest-portfolio-availability'
  location: rgLocation
  tags: union(tags, hiddenLinkTag)
  kind: 'standard'
  properties: {
    SyntheticMonitorId: 'webtest-portfolio-availability'
    Name: 'Rock Automaton Portfolio Availability'
    Description: 'Checks HTTPS availability of the public portfolio homepage from UK South and West Europe every 15 minutes.'
    Enabled: true
    Frequency: 900
    Timeout: 30
    Kind: 'standard'
    RetryEnabled: true
    Locations: [
      { Id: 'emea-gb-db3-azr' }
      { Id: 'emea-nl-ams-azr' }
    ]
    Request: {
      RequestUrl: siteEndpoint
      HttpVerb: 'GET'
      ParseDependentRequests: false
    }
    ValidationRules: {
      ExpectedHttpStatusCode: 200
      SSLCheck: true
      SSLCertRemainingLifetimeCheck: 7
    }
  }
}

resource availabilityAlert 'Microsoft.Insights/metricAlerts@2026-01-01' = {
  name: 'alert-portfolio-availability'
  location: 'global'
  tags: tags
  properties: {
    description: 'Fires when portfolio availability drops below 100% over 15 minutes.'
    severity: 1
    enabled: true
    scopes: [
      appInsights.id
      availabilityTest.id
    ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.WebtestLocationAvailabilityCriteria'
      webTestId: availabilityTest.id
      componentId: appInsights.id
      failedLocationCount: 2
    }
    actions: [
      {
        actionGroupId: actionGroup.id
      }
    ]
  }
}

@description('Resource ID of the Static Web App.')
output staticWebAppId string = staticWebApp.id

@description('Name of the Static Web App.')
output staticWebAppName string = staticWebApp.name

@description('Default hostname assigned to the Static Web App.')
output defaultHostname string = staticWebApp.properties.defaultHostname

@description('Public HTTPS URL of the portfolio site.')
output siteUrl string = 'https://${staticWebApp.properties.defaultHostname}'

@description('Azure-managed sender address used by the contact form API.')
output acsEmailSenderAddress string = 'DoNotReply@${emailDomain.properties.mailFromSenderDomain}'

@description('Storage Account name backing contact lead storage.')
output storageAccountName string = storage.name

@description('Application Insights component name.')
output appInsightsName string = appInsights.name

@description('Log Analytics workspace resource ID.')
output logAnalyticsWorkspaceId string = logAnalytics.id

@description('Azure Monitor Action Group name for portfolio alerts.')
output actionGroupName string = actionGroup.name

@description('Application Insights availability test name.')
output webTestName string = availabilityTest.name
