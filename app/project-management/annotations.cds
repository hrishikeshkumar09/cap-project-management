using TaskService as service from '../../srv/service';

annotate service.Projects with @odata.draft.enabled;

annotate service.Projects with @(
    UI.FieldGroup #GeneratedGroup : {
        $Type : 'UI.FieldGroupType',
        Data : [
            {
                $Type : 'UI.DataField',
                Label : 'name',
                Value : name,
            },
            {
                $Type : 'UI.DataField',
                Label : 'description',
                Value : description,
            },
            {
                $Type : 'UI.DataField',
                Label : 'startDate',
                Value : startDate,
            },
            {
                $Type : 'UI.DataField',
                Label : 'endDate',
                Value : endDate,
            },
            {
                $Type : 'UI.DataField',
                Label : 'status',
                Value : status,
            }
        ],
    },
    UI.Facets : [
        {
            $Type : 'UI.ReferenceFacet',
            ID : 'GeneratedFacet1',
            Label : 'General Information',
            Target : '@UI.FieldGroup#GeneratedGroup',
        },
        {
            $Type : 'UI.ReferenceFacet',
            ID : 'TasksFacet',
            Label : 'Tasks',
            Target : 'tasks/@UI.LineItem', // This points to the Tasks of the current project
        },
        {
            $Type : 'UI.ReferenceFacet',
            Label : 'All Users',
            Target : 'toUsers/@UI.LineItem'  
        }
    ],

    UI.HeaderInfo : {
        $Type : 'UI.HeaderInfoType',
        TypeName : 'Project', 
        TypeNamePlural : 'Projects', 
        Title : {
            $Type : 'UI.DataField',
            Value : name
        },
        Description : { 
            $Type : 'UI.DataField',
            Value : description
        }
    },

    UI.LineItem : [
        {
            $Type : 'UI.DataField',
            Label : 'name',
            Value : name,
        },
        {
            $Type : 'UI.DataField',
            Label : 'description',
            Value : description,
        },
        {
            $Type : 'UI.DataField',
            Label : 'startDate',
            Value : startDate,
        },
        {
            $Type : 'UI.DataField',
            Label : 'endDate',
            Value : endDate,
        },
        {
            $Type : 'UI.DataField',
            Label : 'status',
            Value : status,
        },
    ],

);


// Annotations for TaskService.Tasks (to enable CRUD operations)
annotate service.Tasks with @(

  UI.FieldGroup #General : { 
      $Type : 'UI.FieldGroupType',
      Data : [
          { $Type : 'UI.DataField', Label : 'Title', Value : title },
          { $Type : 'UI.DataField', Label : 'Description', Value : description },
          { $Type : 'UI.DataField', Label : 'Due Date', Value : dueDate },
          { $Type : 'UI.DataField', Label : 'Priority', Value : priority },
          { $Type : 'UI.DataField', Label : 'Status', Value : status },
          //{ $Type : 'UI.DataField', Label : 'Project', Value : project.name }
      ],
  },
  UI.Facets : [
    {
      $Type : 'UI.ReferenceFacet',
      Label : 'General Information',
      Target : '@UI.FieldGroup#General'
    },
    { 
        $Type: 'UI.ReferenceFacet', 
        Target: 'assignedUsers/@UI.LineItem', 
        Label: 'Assigned Users' 
    } 
  ],

   UI.HeaderInfo : {
        $Type : 'UI.HeaderInfoType',
        TypeName : 'Task', 
        TypeNamePlural : 'Tasks', 
        Title : {
            $Type : 'UI.DataField',
            Value : title 
        },
        Description : { 
            $Type : 'UI.DataField',
            Value : project.name
        }
    },

    UI.LineItem: [ 
        { Value: title },
        { Value: status },
        { Value: dueDate },
        { Value: priority },
        
        { Value: userCount, Label: 'Assigned Users' },
        {
            $Type : 'UI.DataFieldForAction',
            Label : 'Mark as In Progress',
            Action : 'TaskService.markAsInProgress',
        },
        {
            $Type : 'UI.DataFieldForAction',
            Label : 'Mark as Completed',
            Action : 'TaskService.markAsCompleted',
        }
    ],
);

annotate service.Tasks with {
    status @Common.ValueListWithFixedValues : true;
};

// annotate service.Tasks with {
//   status @(
//     Common.ValueList : {
//       $Type : 'Common.ValueListType',
//       CollectionPath : 'StatusValueHelp',
//       Parameters : [
//         {
//           $Type : 'Common.ValueListParameterInOut',
//           LocalDataProperty : status,
//           ValueListProperty : 'code'
//         },
//         {
//           $Type : 'Common.ValueListParameterDisplayOnly',
//           ValueListProperty : 'name'
//         }
//       ]
//     }
//   )
// };

annotate service.TaskAssignments with @(
  UI.HeaderInfo: {
    TypeName: 'Assignment',
    TypeNamePlural: 'Assignments',
    Title: { Value: user.firstName }, 
    Description: { Value: user.email }
  },

  UI.LineItem: [
    //This field is the dropdown for selection
    { 
        Value: user_ID, 
        Label: 'User'    
    },

    { Value: user.firstName, Label: 'First Name' },
    { Value: user.lastName, Label: 'Last Name' }
  ]
){
  user @( 
    Common.ValueList : {
        $Type : 'Common.ValueListType',
        
        // 1. Point back to the main 'Users' entity set
        CollectionPath : 'Users',

        Parameters : [
            {
                $Type : 'Common.ValueListParameterInOut',
                LocalDataProperty : user_ID,
                ValueListProperty : 'ID'
            },
            
            // These are the columns to SHOW in the selection pop-up
            {
                $Type : 'Common.ValueListParameterDisplayOnly',
                ValueListProperty : 'email'
            },
            {
                $Type : 'Common.ValueListParameterDisplayOnly',
                ValueListProperty : 'firstName'
            },
            {
                $Type : 'Common.ValueListParameterDisplayOnly',
                ValueListProperty : 'lastName'
            }
        ]
    },
    
    Common.Text: user.email,
    Common.TextArrangement: #TextFirst
  );
};

// Annotations for Users entity
annotate service.Users with @(

  UI.HeaderInfo: {
    TypeName: 'User',
    TypeNamePlural: 'Users',
    Title: { Value: ID }, 
    Description: { Value: firstName } 
  },
  UI.LineItem : [
    { $Type: 'UI.DataField', Value: firstName, Label: 'First Name' },
    { $Type: 'UI.DataField', Value: lastName, Label: 'Last Name' },
    { $Type: 'UI.DataField', Value: email, Label: 'Email ID'}
 ],

 UI.SelectionFields: [ // Fields available for searching 
    ID, firstName, lastName, email 
 ],

  UI.UpdateHidden       : true,
  UI.DeleteHidden       : true,
  UI.CreateHidden       : true,
  //UI.DraftAction        : Disabled,
  //Capabilities.Insertable : false,
  Capabilities.Updatable  : false,
  Capabilities.Deletable  : false
);

